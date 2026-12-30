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
const { StockMovement, MOVEMENT_TYPES } = require('../models/StockMovement.model');
const { Order, ORDER_STATUSES } = require('../models/Order.model');

const DAY_MS = 24 * 60 * 60 * 1000;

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

describe('Delivery Flow: Assignment, Isolation, OTP, COD & Stock Deduction', () => {
  let replSet;
  let storeA;
  let storeB;
  let deliveryA;
  let deliveryB;
  let med;
  let batch;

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
      StockMovement.deleteMany({}),
      Order.deleteMany({}),
    ]);

    [storeA, storeB] = await Store.create([
      {
        name: 'Pooja Medical Store (Rambha)',
        code: 'POOJA_RAMBHA',
        address: { line1: 'Rambha', city: 'Betul', state: 'MP' },
        phone: '8959334820',
        drugLicenceNo: 'PLACEHOLDER-DL-RAMBHA',
        gstin: 'PLACEHOLDER-GSTIN-RAMBHA',
        timings: '9:00 AM – 8:00 PM',
      },
      {
        name: 'Shree Shyam Medical Store (Chandu)',
        code: 'SHREE_SHYAM_CHANDU',
        address: { line1: 'Chandu', city: 'Betul', state: 'MP' },
        phone: '7898270204',
        drugLicenceNo: 'PLACEHOLDER-DL-CHANDU',
        gstin: 'PLACEHOLDER-GSTIN-CHANDU',
        timings: '9:00 AM – 8:00 PM',
      },
    ]);

    const hash = await bcrypt.hash('Pass@1234', 10);
    [, , , deliveryA, deliveryB] = await User.create([
      {
        name: 'Customer D',
        email: 'cust@deliv.test',
        phone: '9000000041',
        passwordHash: hash,
        role: ROLES.CUSTOMER,
      },
      {
        name: 'Pharmacist A',
        email: 'pharma@deliv.test',
        phone: '9000000042',
        passwordHash: hash,
        role: ROLES.PHARMACIST,
        assignedStores: [storeA._id],
      },
      {
        name: 'Staff A',
        email: 'staff@deliv.test',
        phone: '9000000043',
        passwordHash: hash,
        role: ROLES.STAFF,
        assignedStores: [storeA._id],
      },
      {
        name: 'Delivery A',
        email: 'delivA@deliv.test',
        phone: '9000000044',
        passwordHash: hash,
        role: ROLES.DELIVERY,
        assignedStores: [storeA._id],
      },
      {
        name: 'Delivery B',
        email: 'delivB@deliv.test',
        phone: '9000000045',
        passwordHash: hash,
        role: ROLES.DELIVERY,
        assignedStores: [storeB._id],
      },
    ]);

    med = await Medicine.create({
      name: 'Dolo 650',
      salt: 'Paracetamol',
      manufacturer: 'Micro Labs',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'NONE',
    });

    const now = Date.now();
    batch = await Batch.create({
      storeId: storeA._id,
      medicineId: med._id,
      batchNo: 'DOLO-DEL-1',
      mfgDate: new Date(now - 10 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 30,
      purchasePrice: 20,
      quantity: 10,
      reservedQuantity: 0,
    });
  });

  afterAll(async () => {
    await disconnectDB();
    if (replSet) {
      await replSet.stop();
    }
  });

  const placeApproveAndPack = async () => {
    const { agent: custAgent, csrfToken: custCsrf } = await loginAs('cust@deliv.test', 'Pass@1234');
    const ordRes = await custAgent
      .post('/api/v1/orders')
      .set('X-CSRF-Token', custCsrf)
      .send({
        storeId: storeA._id.toString(),
        paymentMethod: 'COD',
        deliveryAddress: {
          line1: 'Near Bus Stand, Rambha',
          city: 'Betul',
          pincode: '460001',
          phone: '9876543210',
        },
        items: [{ medicineId: med._id.toString(), quantity: 3 }],
      });
    const orderId = ordRes.body.order._id;

    const { agent: pharmaAgent, csrfToken: pharmaCsrf } = await loginAs('pharma@deliv.test', 'Pass@1234');
    await pharmaAgent
      .patch(`/api/v1/stores/${storeA._id}/orders/${orderId}/status`)
      .set('X-CSRF-Token', pharmaCsrf)
      .send({ status: ORDER_STATUSES.APPROVED });

    const { agent: staffAgent, csrfToken: staffCsrf } = await loginAs('staff@deliv.test', 'Pass@1234');
    await staffAgent
      .patch(`/api/v1/stores/${storeA._id}/orders/${orderId}/status`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ status: ORDER_STATUSES.PACKED });

    return { orderId, custAgent, staffAgent, staffCsrf };
  };

  test('enforces same-branch assignment, delivery isolation, OTP, COD, and stock deduction', async () => {
    const { orderId, custAgent, staffAgent, staffCsrf } = await placeApproveAndPack();

    // After APPROVED + PACKED: quantity=10, reservedQuantity=3
    let b = await Batch.findById(batch._id);
    expect(b.quantity).toBe(10);
    expect(b.reservedQuantity).toBe(3);

    // Branch delivery-persons list returns only same-branch delivery partner
    const dpListRes = await staffAgent.get(`/api/v1/stores/${storeA._id}/delivery-persons`);
    expect(dpListRes.status).toBe(200);
    expect(dpListRes.body.deliveryPersons).toHaveLength(1);
    expect(dpListRes.body.deliveryPersons[0]._id).toBe(deliveryA._id.toString());

    // Customer cannot list branch delivery partners or assign delivery
    const custDpAttempt = await custAgent.get(`/api/v1/stores/${storeA._id}/delivery-persons`);
    expect(custDpAttempt.status).toBe(403);

    // Reject assigning Delivery B (different branch)
    const crossBranchAssign = await staffAgent
      .post(`/api/v1/stores/${storeA._id}/orders/${orderId}/assign-delivery`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ deliveryPersonId: deliveryB._id.toString() });
    expect(crossBranchAssign.status).toBe(403);

    // Reject generic /status jump to OUT_FOR_DELIVERY
    const badJump = await staffAgent
      .patch(`/api/v1/stores/${storeA._id}/orders/${orderId}/status`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ status: ORDER_STATUSES.OUT_FOR_DELIVERY });
    expect(badJump.status).toBe(400);

    // Assign Delivery A (same branch) -> succeeds
    const assignRes = await staffAgent
      .post(`/api/v1/stores/${storeA._id}/orders/${orderId}/assign-delivery`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ deliveryPersonId: deliveryA._id.toString() });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.order.status).toBe(ORDER_STATUSES.OUT_FOR_DELIVERY);
    expect(assignRes.body.order.deliveryOtpHash).toBeUndefined();
    expect(assignRes.body.order.deliveryOtpCipher).toBeUndefined();

    // Delivery B sees 0 orders
    const { agent: delivBAgent, csrfToken: delivBCsrf } = await loginAs('delivB@deliv.test', 'Pass@1234');
    const delivBList = await delivBAgent.get('/api/v1/deliveries/my');
    expect(delivBList.status).toBe(200);
    expect(delivBList.body.items).toHaveLength(0);

    // Delivery A sees the assigned order with address & phone
    const { agent: delivAAgent, csrfToken: delivACsrf } = await loginAs('delivA@deliv.test', 'Pass@1234');
    const delivAList = await delivAAgent.get('/api/v1/deliveries/my');
    expect(delivAList.status).toBe(200);
    expect(delivAList.body.items).toHaveLength(1);
    expect(delivAList.body.items[0].deliveryAddress.line1).toBe('Near Bus Stand, Rambha');
    expect(delivAList.body.items[0].customerId.phone).toBe('9000000041');

    // Customer sees 6-digit deliveryOtp on /orders/my
    const custOrders = await custAgent.get('/api/v1/orders/my');
    expect(custOrders.status).toBe(200);
    const otp = custOrders.body.items[0].deliveryOtp;
    expect(otp).toMatch(/^\d{6}$/);

    // Delivery B cannot confirm Delivery A's order
    const hijackRes = await delivBAgent
      .post(`/api/v1/deliveries/${orderId}/confirm`)
      .set('X-CSRF-Token', delivBCsrf)
      .send({ otp, codCollectedAmount: 90 });
    expect(hijackRes.status).toBe(403);

    // Wrong COD amount rejected
    const badCodRes = await delivAAgent
      .post(`/api/v1/deliveries/${orderId}/confirm`)
      .set('X-CSRF-Token', delivACsrf)
      .send({ otp, codCollectedAmount: 50 });
    expect(badCodRes.status).toBe(400);

    // Valid OTP & exact COD amount (3 * 30 = 90) -> DELIVERED + stock deducted
    const confirmRes = await delivAAgent
      .post(`/api/v1/deliveries/${orderId}/confirm`)
      .set('X-CSRF-Token', delivACsrf)
      .send({ otp, codCollectedAmount: 90 });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.order.status).toBe(ORDER_STATUSES.DELIVERED);
    expect(confirmRes.body.order.codCollectedAmount).toBe(90);
    expect(confirmRes.body.order.paymentStatus).toBe('PAID');

    b = await Batch.findById(batch._id);
    expect(b.quantity).toBe(7);
    expect(b.reservedQuantity).toBe(0);

    const dispatchMove = await StockMovement.findOne({
      referenceId: orderId,
      type: MOVEMENT_TYPES.ONLINE_DISPATCH,
    });
    expect(dispatchMove).not.toBeNull();
    expect(dispatchMove.quantityDelta).toBe(-3);
    expect(dispatchMove.balanceAfter).toBe(7);
  });

  test('limits invalid OTP attempts to 5', async () => {
    const { orderId, staffAgent, staffCsrf } = await placeApproveAndPack();

    await staffAgent
      .post(`/api/v1/stores/${storeA._id}/orders/${orderId}/assign-delivery`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ deliveryPersonId: deliveryA._id.toString() });

    const { agent: delivAAgent, csrfToken: delivACsrf } = await loginAs('delivA@deliv.test', 'Pass@1234');

    for (let i = 0; i < 5; i += 1) {
      const badOtp = await delivAAgent
        .post(`/api/v1/deliveries/${orderId}/confirm`)
        .set('X-CSRF-Token', delivACsrf)
        .send({ otp: '000000', codCollectedAmount: 90 });
      expect(badOtp.status).toBe(400);
    }

    // 6th attempt must be locked with 429
    const lockedRes = await delivAAgent
      .post(`/api/v1/deliveries/${orderId}/confirm`)
      .set('X-CSRF-Token', delivACsrf)
      .send({ otp: '000000', codCollectedAmount: 90 });
    expect(lockedRes.status).toBe(429);
  });
});
