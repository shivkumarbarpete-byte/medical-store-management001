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
const Supplier = require('../models/Supplier.model');
const Batch = require('../models/Batch.model');
const Purchase = require('../models/Purchase.model');
const { StockMovement, MOVEMENT_TYPES } = require('../models/StockMovement.model');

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

describe('Phase 2: Medicines, Suppliers, Purchases, Batches & Alerts', () => {
  let replSet;
  let storeA;
  let storeB;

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
      Supplier.deleteMany({}),
      Batch.deleteMany({}),
      Purchase.deleteMany({}),
      StockMovement.deleteMany({}),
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
    await User.create([
      {
        name: 'Owner',
        email: 'owner@p2.test',
        phone: '9000000010',
        passwordHash: hash,
        role: ROLES.OWNER,
      },
      {
        name: 'Staff A',
        email: 'staff@p2.test',
        phone: '9000000011',
        passwordHash: hash,
        role: ROLES.STAFF,
        assignedStores: [storeA._id],
      },
    ]);
  });

  afterAll(async () => {
    await disconnectDB();
    if (replSet) {
      await replSet.stop();
    }
  });

  test('GST rates and schedules are editable by Owner only and enforced on Medicine creation', async () => {
    const { agent: staffAgent, csrfToken: staffCsrf } = await loginAs('staff@p2.test', 'Pass@1234');
    const denyRes = await staffAgent
      .patch('/api/v1/settings/tax-schedules')
      .set('X-CSRF-Token', staffCsrf)
      .send({ gstRates: [0, 5, 12, 18, 28, 3] });
    expect(denyRes.status).toBe(403);

    const { agent: ownerAgent, csrfToken: ownerCsrf } = await loginAs('owner@p2.test', 'Pass@1234');
    const updateRes = await ownerAgent
      .patch('/api/v1/settings/tax-schedules')
      .set('X-CSRF-Token', ownerCsrf)
      .send({ gstRates: [0, 3, 5, 12, 18, 28] });
    expect(updateRes.status).toBe(200);

    // Invalid GST rate rejected
    const badMed = await ownerAgent
      .post('/api/v1/medicines')
      .set('X-CSRF-Token', ownerCsrf)
      .send({
        name: 'Bad GST Med',
        salt: 'Test',
        manufacturer: 'Cipla',
        form: 'Tablet',
        hsnCode: '3004',
        gstRate: 99,
        schedule: 'NONE',
      });
    expect(badMed.status).toBe(400);

    // Custom GST rate 3% and Schedule H1 auto-forces prescriptionRequired: true
    const goodMed = await ownerAgent
      .post('/api/v1/medicines')
      .set('X-CSRF-Token', ownerCsrf)
      .send({
        name: 'Alprazolam 0.5mg',
        salt: 'Alprazolam',
        manufacturer: 'Torrent',
        form: 'Tablet',
        hsnCode: '3004',
        gstRate: 3,
        schedule: 'H1',
        prescriptionRequired: false,
      });
    expect(goodMed.status).toBe(201);
    expect(goodMed.body.medicine.prescriptionRequired).toBe(true);
  });

  test('purchase entry increases stock & logs movement atomically, and rolls back on failure', async () => {
    const { agent: staffAgent, csrfToken: staffCsrf } = await loginAs('staff@p2.test', 'Pass@1234');

    const medRes = await staffAgent
      .post('/api/v1/medicines')
      .set('X-CSRF-Token', staffCsrf)
      .send({
        name: 'Dolo 650',
        salt: 'Paracetamol',
        manufacturer: 'Micro Labs',
        form: 'Tablet',
        hsnCode: '3004',
        gstRate: 12,
        schedule: 'NONE',
        reorderLevel: 5,
      });
    const medId = medRes.body.medicine._id;

    const supRes = await staffAgent
      .post('/api/v1/suppliers')
      .set('X-CSRF-Token', staffCsrf)
      .send({ name: 'Betul Pharma Distributors', phone: '9876500001' });
    const supId = supRes.body.supplier._id;

    const mfg = new Date(Date.now() - 30 * DAY_MS).toISOString();
    const exp = new Date(Date.now() + 365 * DAY_MS).toISOString();

    // Unassigned storeB must return 403
    const crossBranch = await staffAgent
      .post(`/api/v1/stores/${storeB._id}/purchases`)
      .set('X-CSRF-Token', staffCsrf)
      .send({
        supplierId: supId,
        invoiceNo: 'INV-CROSS-1',
        invoiceDate: new Date().toISOString(),
        paidAmount: 0,
        items: [
          {
            medicineId: medId,
            batchNo: 'B1',
            mfgDate: mfg,
            expiryDate: exp,
            quantity: 10,
            purchasePrice: 20,
            mrp: 30,
          },
        ],
      });
    expect(crossBranch.status).toBe(403);

    // Failed transaction (2nd item has non-existent medicineId) must roll back 1st item
    const rollbackRes = await staffAgent
      .post(`/api/v1/stores/${storeA._id}/purchases`)
      .set('X-CSRF-Token', staffCsrf)
      .send({
        supplierId: supId,
        invoiceNo: 'INV-FAIL-1',
        invoiceDate: new Date().toISOString(),
        paidAmount: 0,
        items: [
          {
            medicineId: medId,
            batchNo: 'B-ROLLBACK',
            mfgDate: mfg,
            expiryDate: exp,
            quantity: 20,
            purchasePrice: 15,
            mrp: 25,
          },
          {
            medicineId: '507f1f77bcf86cd799439011',
            batchNo: 'B-BAD',
            mfgDate: mfg,
            expiryDate: exp,
            quantity: 5,
            purchasePrice: 10,
            mrp: 15,
          },
        ],
      });
    expect(rollbackRes.status).toBe(400);
    expect(await Batch.countDocuments({ storeId: storeA._id })).toBe(0);

    // Valid purchase on assigned storeA
    const okRes = await staffAgent
      .post(`/api/v1/stores/${storeA._id}/purchases`)
      .set('X-CSRF-Token', staffCsrf)
      .send({
        supplierId: supId,
        invoiceNo: 'INV-OK-1',
        invoiceDate: new Date().toISOString(),
        paidAmount: 100,
        items: [
          {
            medicineId: medId,
            batchNo: 'B-OK-1',
            mfgDate: mfg,
            expiryDate: exp,
            quantity: 25,
            purchasePrice: 10,
            mrp: 18,
          },
        ],
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.purchase.totalAmount).toBe(250);
    expect(okRes.body.purchase.dueAmount).toBe(150);

    const batch = await Batch.findOne({ storeId: storeA._id, batchNo: 'B-OK-1' });
    expect(batch.quantity).toBe(25);

    const movement = await StockMovement.findOne({ batchId: batch._id });
    expect(movement.type).toBe(MOVEMENT_TYPES.PURCHASE);
    expect(movement.quantityDelta).toBe(25);
    expect(movement.balanceAfter).toBe(25);

    const supplier = await Supplier.findById(supId);
    expect(supplier.dueBalance).toBe(150);
  });

  test('alerts return expired, 30/60/90 day expiry buckets and low stock; medicines paginate', async () => {
    const { agent, csrfToken } = await loginAs('owner@p2.test', 'Pass@1234');
    const now = Date.now();

    const [med1, med2, med3] = await Medicine.create([
      {
        name: 'Med Alpha',
        salt: 'Salt A',
        manufacturer: 'Mfg A',
        form: 'Tablet',
        hsnCode: '3004',
        gstRate: 12,
        schedule: 'NONE',
        reorderLevel: 10,
      },
      {
        name: 'Med Beta',
        salt: 'Salt B',
        manufacturer: 'Mfg B',
        form: 'Syrup',
        hsnCode: '3004',
        gstRate: 5,
        schedule: 'NONE',
        reorderLevel: 5,
      },
      {
        name: 'Med Gamma',
        salt: 'Salt C',
        manufacturer: 'Mfg C',
        form: 'Capsule',
        hsnCode: '3004',
        gstRate: 18,
        schedule: 'H',
        prescriptionRequired: true,
        reorderLevel: 5,
      },
    ]);

    const mfg = new Date(now - 180 * DAY_MS);
    await Batch.create([
      { storeId: storeA._id, medicineId: med1._id, batchNo: 'EXP', mfgDate: mfg, expiryDate: new Date(now - 5 * DAY_MS), mrp: 20, purchasePrice: 10, quantity: 5 },
      { storeId: storeA._id, medicineId: med1._id, batchNo: 'D30', mfgDate: mfg, expiryDate: new Date(now + 15 * DAY_MS), mrp: 20, purchasePrice: 10, quantity: 4 },
      { storeId: storeA._id, medicineId: med2._id, batchNo: 'D60', mfgDate: mfg, expiryDate: new Date(now + 45 * DAY_MS), mrp: 20, purchasePrice: 10, quantity: 20 },
      { storeId: storeA._id, medicineId: med3._id, batchNo: 'D90', mfgDate: mfg, expiryDate: new Date(now + 75 * DAY_MS), mrp: 20, purchasePrice: 10, quantity: 10 },
    ]);

    const alertRes = await agent.get(`/api/v1/stores/${storeA._id}/alerts`);
    expect(alertRes.status).toBe(200);
    expect(alertRes.body.alerts.expired).toHaveLength(1);
    expect(alertRes.body.alerts.expiringIn30Days).toHaveLength(1);
    expect(alertRes.body.alerts.expiringIn60Days).toHaveLength(1);
    expect(alertRes.body.alerts.expiringIn90Days).toHaveLength(1);

    // Med Alpha has 4 non-expired units (<= reorderLevel 10), so it must appear in lowStock
    const lowAlpha = alertRes.body.alerts.lowStock.find((m) => m.name === 'Med Alpha');
    expect(lowAlpha).toBeDefined();
    expect(lowAlpha.availableStock).toBe(4);

    // Pagination check
    const pageRes = await agent
      .get('/api/v1/medicines?page=1&limit=2')
      .set('X-CSRF-Token', csrfToken);
    expect(pageRes.status).toBe(200);
    expect(pageRes.body.items).toHaveLength(2);
    expect(pageRes.body.pagination.total).toBe(3);
    expect(pageRes.body.pagination.totalPages).toBe(2);
  });
});
