require('./setup');

const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const Store = require('../models/Store.model');
const { User, ROLES } = require('../models/User.model');
const TaxScheduleConfig = require('../models/TaxScheduleConfig.model');
const Medicine = require('../models/Medicine.model');
const Batch = require('../models/Batch.model');
const { Prescription } = require('../models/Prescription.model');
const { Order, ORDER_STATUSES } = require('../models/Order.model');
const AuditLog = require('../models/AuditLog.model');

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const loginAs = async (email, password) => {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/v1/csrf-token');
  const csrfToken = csrfRes.body.csrfToken;
  await agent
    .post('/api/v1/auth/login')
    .set('X-CSRF-Token', csrfToken)
    .send({ email, password });
  return { agent, csrfToken };
};

describe('Phase 4: Customer Ordering, Prescriptions, State Machine & Stock Reservation', () => {
  let replSet;
  let store;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    await connectDB(replSet.getUri());
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Store.deleteMany({}),
      TaxScheduleConfig.deleteMany({}),
      Medicine.deleteMany({}),
      Batch.deleteMany({}),
      Prescription.deleteMany({}),
      Order.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);

    store = await Store.create({
      name: 'Pooja Medical Store (Rambha)',
      code: 'POOJA_RAMBHA',
      address: { line1: 'Rambha', city: 'Betul', state: 'MP' },
      phone: '8959334820',
      drugLicenceNo: 'PLACEHOLDER-DL-RAMBHA',
      gstin: 'PLACEHOLDER-GSTIN-RAMBHA',
      timings: '9:00 AM – 8:00 PM',
    });

    const hash = await bcrypt.hash('Pass@1234', 10);
    await User.create([
      {
        name: 'Customer 1',
        email: 'cust1@p4.test',
        phone: '9000000031',
        passwordHash: hash,
        role: ROLES.CUSTOMER,
      },
      {
        name: 'Customer 2',
        email: 'cust2@p4.test',
        phone: '9000000032',
        passwordHash: hash,
        role: ROLES.CUSTOMER,
      },
      {
        name: 'Pharmacist 1',
        email: 'pharma@p4.test',
        phone: '9000000033',
        passwordHash: hash,
        role: ROLES.PHARMACIST,
        assignedStores: [store._id],
      },
    ]);
  });

  afterAll(async () => {
    await disconnectDB();
    if (replSet) {
      await replSet.stop();
    }
  });

  test('blocks Schedule X medicines from online ordering', async () => {
    const schedX = await Medicine.create({
      name: 'Morphine Test',
      salt: 'Morphine',
      manufacturer: 'Test',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'X',
      prescriptionRequired: true,
    });

    const now = Date.now();
    await Batch.create({
      storeId: store._id,
      medicineId: schedX._id,
      batchNo: 'X-01',
      mfgDate: new Date(now - 10 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 100,
      purchasePrice: 70,
      quantity: 10,
    });

    const { agent, csrfToken } = await loginAs('cust1@p4.test', 'Pass@1234');
    const res = await agent
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrfToken)
      .send({
        storeId: store._id.toString(),
        items: [{ medicineId: schedX._id.toString(), quantity: 1 }],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Schedule X/i);
  });

  test('private prescription validates magic bytes, blocks IDOR, and logs access', async () => {
    const { agent: cust1, csrfToken: csrf1 } = await loginAs('cust1@p4.test', 'Pass@1234');

    // Fake PNG (invalid magic bytes) must fail
    const badUpload = await cust1
      .post('/api/v1/prescriptions')
      .set('X-CSRF-Token', csrf1)
      .field('storeId', store._id.toString())
      .attach('file', Buffer.from('not-a-real-png'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(badUpload.status).toBe(400);

    // Valid PNG upload
    const okUpload = await cust1
      .post('/api/v1/prescriptions')
      .set('X-CSRF-Token', csrf1)
      .field('storeId', store._id.toString())
      .attach('file', VALID_PNG_BUFFER, {
        filename: 'rx.png',
        contentType: 'image/png',
      });
    expect(okUpload.status).toBe(201);
    const rxId = okUpload.body.prescription._id;

    // Another customer cannot access it (IDOR blocked)
    const { agent: cust2 } = await loginAs('cust2@p4.test', 'Pass@1234');
    const idorRes = await cust2.get(`/api/v1/prescriptions/${rxId}/file`);
    expect(idorRes.status).toBe(403);

    // Assigned Pharmacist can access it and AuditLog records PRESCRIPTION_ACCESSED
    const { agent: pharma } = await loginAs('pharma@p4.test', 'Pass@1234');
    const pharmaRes = await pharma.get(`/api/v1/prescriptions/${rxId}/file`);
    expect(pharmaRes.status).toBe(200);

    const accessLog = await AuditLog.findOne({
      action: 'PRESCRIPTION_ACCESSED',
      targetId: rxId,
    });
    expect(accessLog).not.toBeNull();
  });

  test('enforces state machine, reserves stock on approval, and releases on cancel or timeout', async () => {
    const med = await Medicine.create({
      name: 'Amoxicillin 500',
      salt: 'Amoxicillin',
      manufacturer: 'Cipla',
      form: 'Capsule',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'H',
      prescriptionRequired: true,
    });

    const now = Date.now();
    const batch = await Batch.create({
      storeId: store._id,
      medicineId: med._id,
      batchNo: 'AMOX-1',
      mfgDate: new Date(now - 10 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 120,
      purchasePrice: 80,
      quantity: 10,
    });

    const { agent: cust1, csrfToken: csrf1 } = await loginAs('cust1@p4.test', 'Pass@1234');
    const rxRes = await cust1
      .post('/api/v1/prescriptions')
      .set('X-CSRF-Token', csrf1)
      .field('storeId', store._id.toString())
      .attach('file', VALID_PNG_BUFFER, { filename: 'rx.png', contentType: 'image/png' });
    const rxId = rxRes.body.prescription._id;

    const orderRes = await cust1
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrf1)
      .send({
        storeId: store._id.toString(),
        prescriptionId: rxId,
        paymentMethod: 'COD',
        items: [{ medicineId: med._id.toString(), quantity: 4 }],
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order._id;

    const { agent: pharma, csrfToken: pharmaCsrf } = await loginAs('pharma@p4.test', 'Pass@1234');

    // Invalid state jump PLACED -> DELIVERED rejected
    const badJump = await pharma
      .patch(`/api/v1/stores/${store._id}/orders/${orderId}/status`)
      .set('X-CSRF-Token', pharmaCsrf)
      .send({ status: ORDER_STATUSES.DELIVERED });
    expect(badJump.status).toBe(400);

    // Pharmacist approves -> reserves 4 units
    const approveRes = await pharma
      .patch(`/api/v1/stores/${store._id}/orders/${orderId}/status`)
      .set('X-CSRF-Token', pharmaCsrf)
      .send({ status: ORDER_STATUSES.APPROVED });
    expect(approveRes.status).toBe(200);

    let updatedBatch = await Batch.findById(batch._id);
    expect(updatedBatch.reservedQuantity).toBe(4);

    // Customer cancels -> releases 4 units
    const cancelRes = await cust1
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set('X-CSRF-Token', csrf1)
      .send({ reason: 'Changed mind' });
    expect(cancelRes.status).toBe(200);

    updatedBatch = await Batch.findById(batch._id);
    expect(updatedBatch.reservedQuantity).toBe(0);

    // Place a 2nd order, approve it, expire its reservation, and trigger release-expired
    const order2Res = await cust1
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrf1)
      .send({
        storeId: store._id.toString(),
        prescriptionId: rxId,
        paymentMethod: 'COD',
        items: [{ medicineId: med._id.toString(), quantity: 3 }],
      });
    const order2Id = order2Res.body.order._id;

    await pharma
      .patch(`/api/v1/stores/${store._id}/orders/${order2Id}/status`)
      .set('X-CSRF-Token', pharmaCsrf)
      .send({ status: ORDER_STATUSES.APPROVED });

    updatedBatch = await Batch.findById(batch._id);
    expect(updatedBatch.reservedQuantity).toBe(3);

    await Order.findByIdAndUpdate(order2Id, {
      reservationExpiresAt: new Date(Date.now() - 60 * 1000),
    });

    const timeoutRes = await pharma
      .post(`/api/v1/stores/${store._id}/orders/release-expired`)
      .set('X-CSRF-Token', pharmaCsrf);
    expect(timeoutRes.status).toBe(200);
    expect(timeoutRes.body.releasedCount).toBe(1);

    updatedBatch = await Batch.findById(batch._id);
    expect(updatedBatch.reservedQuantity).toBe(0);
  });

  test('orders become REQUEST_ONLY when Owner turns online payment and delivery OFF', async () => {
    await Store.findByIdAndUpdate(store._id, {
      onlinePaymentEnabled: false,
      deliveryEnabled: false,
    });

    const otcMed = await Medicine.create({
      name: 'Dolo 650',
      salt: 'Paracetamol',
      manufacturer: 'Micro Labs',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'NONE',
    });

    const now = Date.now();
    await Batch.create({
      storeId: store._id,
      medicineId: otcMed._id,
      batchNo: 'DOLO-1',
      mfgDate: new Date(now - 10 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 30,
      purchasePrice: 20,
      quantity: 10,
    });

    const { agent: cust1, csrfToken: csrf1 } = await loginAs('cust1@p4.test', 'Pass@1234');
    const res = await cust1
      .post('/api/v1/orders')
      .set('X-CSRF-Token', csrf1)
      .send({
        storeId: store._id.toString(),
        paymentMethod: 'ONLINE',
        items: [{ medicineId: otcMed._id.toString(), quantity: 2 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.order.isRequestOnly).toBe(true);
    expect(res.body.order.paymentMethod).toBe('REQUEST_ONLY');
    expect(res.body.order.paymentStatus).toBe('NOT_REQUIRED');
  });
});
