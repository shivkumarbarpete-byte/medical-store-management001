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
const { StockMovement } = require('../models/StockMovement.model');
const Invoice = require('../models/Invoice.model');
const H1Register = require('../models/H1Register.model');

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

describe('Phase 3: Counter Billing, FEFO, GST Math, Concurrency & H1 Register', () => {
  let replSet;
  let store;
  let pharmacistUser;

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
      Invoice.deleteMany({}),
      H1Register.deleteMany({}),
    ]);

    store = await Store.create({
      name: 'Pooja Medical Store (Rambha)',
      code: 'POOJA_RAMBHA',
      address: { line1: 'Rambha', city: 'Betul', state: 'MP' },
      phone: '8959334820',
      drugLicenceNo: 'MP-BTL-20-99999',
      gstin: '23BBBBB1111B1Z2',
      timings: '9:00 AM – 8:00 PM',
    });

    const hash = await bcrypt.hash('Pass@1234', 10);
    [, pharmacistUser] = await User.create([
      {
        name: 'Staff Counter 1',
        email: 'staff@p3.test',
        phone: '9000000021',
        passwordHash: hash,
        role: ROLES.STAFF,
        assignedStores: [store._id],
      },
      {
        name: 'Pharmacist 1',
        email: 'pharma@p3.test',
        phone: '9000000022',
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

  test('selects batches by FEFO via barcode, computes MRP-inclusive GST, and includes Licence/GSTIN on invoice', async () => {
    const med = await Medicine.create({
      name: 'Paracetamol 650',
      salt: 'Paracetamol',
      manufacturer: 'Micro Labs',
      form: 'Tablet',
      barcode: '8901234567890',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'NONE',
    });

    const now = Date.now();
    await Batch.create([
      {
        storeId: store._id,
        medicineId: med._id,
        batchNo: 'BATCH-LATE',
        mfgDate: new Date(now - 30 * DAY_MS),
        expiryDate: new Date(now + 180 * DAY_MS),
        mrp: 112,
        purchasePrice: 70,
        quantity: 10,
      },
      {
        storeId: store._id,
        medicineId: med._id,
        batchNo: 'BATCH-EARLY',
        mfgDate: new Date(now - 60 * DAY_MS),
        expiryDate: new Date(now + 20 * DAY_MS),
        mrp: 112,
        purchasePrice: 70,
        quantity: 3,
      },
    ]);

    const { agent, csrfToken } = await loginAs('staff@p3.test', 'Pass@1234');
    const res = await agent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', csrfToken)
      .send({
        customerName: 'Amit Verma',
        paymentMode: 'UPI',
        items: [{ barcode: '8901234567890', quantity: 5 }],
      });

    expect(res.status).toBe(201);
    const inv = res.body.invoice;
    expect(inv.storeSnapshot.drugLicenceNo).toBe('MP-BTL-20-99999');
    expect(inv.storeSnapshot.gstin).toBe('23BBBBB1111B1Z2');

    // FEFO: 3 from BATCH-EARLY, then 2 from BATCH-LATE
    expect(inv.items).toHaveLength(2);
    expect(inv.items[0].batchNo).toBe('BATCH-EARLY');
    expect(inv.items[0].quantity).toBe(3);
    expect(inv.items[1].batchNo).toBe('BATCH-LATE');
    expect(inv.items[1].quantity).toBe(2);

    // MRP-inclusive GST: 5 * 112 = 560 -> taxable = 560 * 100 / 112 = 500, GST = 60
    expect(inv.grandTotal).toBe(560);
    expect(inv.totalTaxable).toBe(500);
    expect(inv.totalGst).toBe(60);
  });

  test('blocks expired batches from ever being sold', async () => {
    const med = await Medicine.create({
      name: 'Expired Med',
      salt: 'Test Salt',
      manufacturer: 'Cipla',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'NONE',
    });

    const now = Date.now();
    const expBatch = await Batch.create({
      storeId: store._id,
      medicineId: med._id,
      batchNo: 'EXP-01',
      mfgDate: new Date(now - 365 * DAY_MS),
      expiryDate: new Date(now - 2 * DAY_MS),
      mrp: 50,
      purchasePrice: 30,
      quantity: 10,
    });

    const { agent, csrfToken } = await loginAs('staff@p3.test', 'Pass@1234');
    const res = await agent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', csrfToken)
      .send({ items: [{ medicineId: med._id.toString(), quantity: 1 }] });

    expect(res.status).toBe(400);
    const reloaded = await Batch.findById(expBatch._id);
    expect(reloaded.quantity).toBe(10);
  });

  test('billing never consumes reserved stock', async () => {
    const med = await Medicine.create({
      name: 'Reserved Med',
      salt: 'Salt R',
      manufacturer: 'Sun',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 5,
      schedule: 'NONE',
    });

    const now = Date.now();
    const batch = await Batch.create({
      storeId: store._id,
      medicineId: med._id,
      batchNo: 'RES-01',
      mfgDate: new Date(now - 30 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 105,
      purchasePrice: 80,
      quantity: 10,
      reservedQuantity: 7, // Only 3 unreserved!
    });

    const { agent, csrfToken } = await loginAs('staff@p3.test', 'Pass@1234');

    // Trying to bill 4 must fail
    const failRes = await agent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', csrfToken)
      .send({ items: [{ medicineId: med._id.toString(), quantity: 4 }] });
    expect(failRes.status).toBe(400);

    // Billing 3 succeeds and leaves 7 reserved intact
    const okRes = await agent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', csrfToken)
      .send({ items: [{ medicineId: med._id.toString(), quantity: 3 }] });
    expect(okRes.status).toBe(201);

    const updated = await Batch.findById(batch._id);
    expect(updated.quantity).toBe(7);
    expect(updated.reservedQuantity).toBe(7);
  });

  test('concurrent billing at two counters never makes stock negative', async () => {
    const med = await Medicine.create({
      name: 'Race Med',
      salt: 'Salt C',
      manufacturer: 'Dr Reddy',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'NONE',
    });

    const now = Date.now();
    const batch = await Batch.create({
      storeId: store._id,
      medicineId: med._id,
      batchNo: 'RACE-01',
      mfgDate: new Date(now - 30 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 112,
      purchasePrice: 80,
      quantity: 5,
      reservedQuantity: 0,
    });

    const [c1, c2] = await Promise.all([
      loginAs('staff@p3.test', 'Pass@1234'),
      loginAs('pharma@p3.test', 'Pass@1234'),
    ]);

    const [res1, res2] = await Promise.all([
      c1.agent
        .post(`/api/v1/stores/${store._id}/billing`)
        .set('X-CSRF-Token', c1.csrfToken)
        .send({ items: [{ medicineId: med._id.toString(), quantity: 4 }] }),
      c2.agent
        .post(`/api/v1/stores/${store._id}/billing`)
        .set('X-CSRF-Token', c2.csrfToken)
        .send({ items: [{ medicineId: med._id.toString(), quantity: 4 }] }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses[0]).toBe(201);
    expect([400, 409]).toContain(statuses[1]);

    const finalBatch = await Batch.findById(batch._id);
    expect(finalBatch.quantity).toBe(1);
    expect(finalBatch.quantity).toBeGreaterThanOrEqual(0);
  });

  test('Schedule H1 requires prescription + pharmacist verification and logs 3-year H1 register', async () => {
    const med = await Medicine.create({
      name: 'Alprazolam 0.5mg',
      salt: 'Alprazolam',
      manufacturer: 'Torrent',
      form: 'Tablet',
      hsnCode: '3004',
      gstRate: 12,
      schedule: 'H1',
      prescriptionRequired: true,
    });

    const now = Date.now();
    await Batch.create({
      storeId: store._id,
      medicineId: med._id,
      batchNo: 'H1-01',
      mfgDate: new Date(now - 30 * DAY_MS),
      expiryDate: new Date(now + 180 * DAY_MS),
      mrp: 56,
      purchasePrice: 35,
      quantity: 20,
    });

    const { agent: staffAgent, csrfToken: staffCsrf } = await loginAs('staff@p3.test', 'Pass@1234');

    // Missing prescription -> 400
    const noRx = await staffAgent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ items: [{ medicineId: med._id.toString(), quantity: 2 }] });
    expect(noRx.status).toBe(400);

    // Prescription present but no pharmacist verifier -> 403
    const noPharma = await staffAgent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', staffCsrf)
      .send({
        prescriptionInfo: {
          prescriberName: 'Dr. R. K. Gupta',
          prescriberAddress: 'Betul Hospital Road',
          patientName: 'Suresh Kumar',
        },
        items: [{ medicineId: med._id.toString(), quantity: 2 }],
      });
    expect(noPharma.status).toBe(403);

    // Verified by pharmacist -> 201 + H1Register entry with >= 3 year retention
    const okRes = await staffAgent
      .post(`/api/v1/stores/${store._id}/billing`)
      .set('X-CSRF-Token', staffCsrf)
      .send({
        verifiedByPharmacistId: pharmacistUser._id.toString(),
        prescriptionInfo: {
          prescriberName: 'Dr. R. K. Gupta',
          prescriberAddress: 'Betul Hospital Road',
          patientName: 'Suresh Kumar',
        },
        items: [{ medicineId: med._id.toString(), quantity: 2 }],
      });
    expect(okRes.status).toBe(201);

    const h1Entries = await H1Register.find({ storeId: store._id });
    expect(h1Entries).toHaveLength(1);
    expect(h1Entries[0].prescriberName).toBe('Dr. R. K. Gupta');
    expect(h1Entries[0].patientName).toBe('Suresh Kumar');
    expect(h1Entries[0].quantity).toBe(2);

    const diffMs = h1Entries[0].retainUntil.getTime() - h1Entries[0].dispensedAt.getTime();
    const threeYearsMs = 3 * 365 * DAY_MS;
    expect(diffMs).toBeGreaterThanOrEqual(threeYearsMs);
  });
});
