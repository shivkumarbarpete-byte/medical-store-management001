require('./setup');

const crypto = require('crypto');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const Store = require('../models/Store.model');
const { User, ROLES } = require('../models/User.model');
const PasswordReset = require('../models/PasswordReset.model');
const AuditLog = require('../models/AuditLog.model');

const getCsrfAgent = async () => {
  const agent = request.agent(app);
  const res = await agent.get('/api/v1/csrf-token');
  return { agent, csrfToken: res.body.csrfToken };
};

describe('Phase 1: Auth, Roles & Branch Access', () => {
  let replSet;
  let storeA;
  let storeB;
  let ownerUser;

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
      PasswordReset.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);

    [storeA, storeB] = await Store.create([
      {
        name: 'Pooja Medical Store (Chicholidhana)',
        code: 'POOJA_CHICHOLIDHANA',
        address: { line1: 'Chicholidhana', city: 'Betul', state: 'MP' },
        phone: '9752385463',
        drugLicenceNo: 'PLACEHOLDER-DL-CHICHOLIDHANA',
        gstin: 'PLACEHOLDER-GSTIN-CHICHOLIDHANA',
        timings: 'TBD',
      },
      {
        name: 'Pooja Medical Store (Rambha)',
        code: 'POOJA_RAMBHA',
        address: { line1: 'Rambha', city: 'Betul', state: 'MP' },
        phone: '8959334820',
        drugLicenceNo: 'PLACEHOLDER-DL-RAMBHA',
        gstin: 'PLACEHOLDER-GSTIN-RAMBHA',
        timings: '9:00 AM – 8:00 PM',
      },
    ]);

    const passwordHash = await bcrypt.hash('OwnerPass@123', 10);
    ownerUser = await User.create({
      name: 'Test Owner',
      email: 'owner@test.local',
      phone: '9000000001',
      passwordHash,
      role: ROLES.OWNER,
      assignedStores: [],
    });
  });

  afterAll(async () => {
    await disconnectDB();
    if (replSet) {
      await replSet.stop();
    }
  });

  test('blocks mutating requests without CSRF token', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'No Csrf',
      email: 'nocsrf@test.local',
      phone: '9876543210',
      password: 'Password@123',
    });

    expect(res.status).toBe(403);
  });

  test('customer self-registration forces Customer role and sets httpOnly cookie', async () => {
    const { agent, csrfToken } = await getCsrfAgent();

    const res = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Rohan Sharma',
        email: 'rohan@test.local',
        phone: '9876543210',
        password: 'Password@123',
        role: 'Owner', // Attempted privilege escalation must be ignored
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe(ROLES.CUSTOMER);
    const setCookies = res.headers['set-cookie'] || [];
    expect(setCookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly'))).toBe(
      true
    );

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('rohan@test.local');
  });

  test('rejects invalid login credentials', async () => {
    const { agent, csrfToken } = await getCsrfAgent();

    const res = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({
        email: ownerUser.email,
        password: 'WrongPassword',
      });

    expect(res.status).toBe(401);
  });

  test('only Owner can create staff; Staff cannot access unassigned branch', async () => {
    const { agent: ownerAgent, csrfToken: ownerCsrf } = await getCsrfAgent();

    // Owner logs in
    const loginOwner = await ownerAgent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', ownerCsrf)
      .send({ email: 'owner@test.local', password: 'OwnerPass@123' });
    expect(loginOwner.status).toBe(200);

    // Owner creates Staff assigned ONLY to storeA
    const createStaffRes = await ownerAgent
      .post('/api/v1/users/staff')
      .set('X-CSRF-Token', ownerCsrf)
      .send({
        name: 'Rambha Staff',
        email: 'staff.a@test.local',
        phone: '9876543211',
        password: 'StaffPass@123',
        role: ROLES.STAFF,
        assignedStores: [storeA._id.toString()],
      });
    expect(createStaffRes.status).toBe(201);
    expect(createStaffRes.body.user.role).toBe(ROLES.STAFF);

    // Staff logs in
    const { agent: staffAgent, csrfToken: staffCsrf } = await getCsrfAgent();
    const staffLogin = await staffAgent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', staffCsrf)
      .send({ email: 'staff.a@test.local', password: 'StaffPass@123' });
    expect(staffLogin.status).toBe(200);

    // Staff can access assigned storeA
    const allowRes = await staffAgent.get(`/api/v1/stores/${storeA._id}`);
    expect(allowRes.status).toBe(200);

    // Staff CANNOT access unassigned storeB
    const denyRes = await staffAgent.get(`/api/v1/stores/${storeB._id}`);
    expect(denyRes.status).toBe(403);

    // Staff CANNOT create another staff user
    const staffCreateAttempt = await staffAgent
      .post('/api/v1/users/staff')
      .set('X-CSRF-Token', staffCsrf)
      .send({
        name: 'Illegal Staff',
        email: 'illegal@test.local',
        phone: '9876543212',
        password: 'Password@123',
        role: ROLES.STAFF,
        assignedStores: [storeA._id.toString()],
      });
    expect(staffCreateAttempt.status).toBe(403);

    // Staff CANNOT edit store settings
    const staffPatchStore = await staffAgent
      .patch(`/api/v1/stores/${storeA._id}`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ timings: '10:00 AM – 9:00 PM' });
    expect(staffPatchStore.status).toBe(403);

    // Owner CAN edit store settings
    const ownerPatchStore = await ownerAgent
      .patch(`/api/v1/stores/${storeA._id}`)
      .set('X-CSRF-Token', ownerCsrf)
      .send({
        drugLicenceNo: 'MP-BTL-20-12345',
        gstin: '23AAAAA0000A1Z5',
        timings: '8:00 AM – 10:00 PM',
      });
    expect(ownerPatchStore.status).toBe(200);
    expect(ownerPatchStore.body.store.drugLicenceNo).toBe('MP-BTL-20-12345');
  });

  test('password reset token is hashed, single-use, and updates password in transaction', async () => {
    const rawToken = 'sample_raw_reset_token_1234567890abcdef';
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await PasswordReset.create({
      userId: ownerUser._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const { agent, csrfToken } = await getCsrfAgent();

    // First reset succeeds
    const resetRes = await agent
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: rawToken, newPassword: 'NewOwnerPass@123' });
    expect(resetRes.status).toBe(200);

    // Re-using same token fails
    const reuseRes = await agent
      .post('/api/v1/auth/reset-password')
      .set('X-CSRF-Token', csrfToken)
      .send({ token: rawToken, newPassword: 'AnotherPass@123' });
    expect(reuseRes.status).toBe(400);

    // Login with new password succeeds
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrfToken)
      .send({ email: 'owner@test.local', password: 'NewOwnerPass@123' });
    expect(loginRes.status).toBe(200);
  });
});
