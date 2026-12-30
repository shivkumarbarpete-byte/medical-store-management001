const bcrypt = require('bcryptjs');
const env = require('../config/env');
const logger = require('../config/logger');
const { connectDB, disconnectDB } = require('../config/db');
const Store = require('../models/Store.model');
const { User, ROLES } = require('../models/User.model');

const SEED_STORES = [
  {
    name: 'Pooja Medical Store (Chicholidhana)',
    code: 'POOJA_CHICHOLIDHANA',
    address: {
      line1: 'Chicholidhana',
      city: 'Betul',
      state: 'Madhya Pradesh',
      pincode: '460001',
    },
    phone: '7223873223',
    whatsapp: '7223873223',
    drugLicenceNo: 'PLACEHOLDER-DL-CHICHOLIDHANA',
    gstin: 'PLACEHOLDER-GSTIN-CHICHOLIDHANA',
    timings: 'TBD',
    pharmacistDetails: {
      name: 'Placeholder Pharmacist',
      registrationNo: 'PLACEHOLDER-REG-01',
      phone: '7223873223',
    },
    deliveryArea: {
      pincodes: ['460001'],
      radiusKm: 5,
      description: 'Chicholidhana & nearby Betul area',
    },
  },
  {
    name: 'Pooja Medical Store (Rambha)',
    code: 'POOJA_RAMBHA',
    address: {
      line1: 'Rambha',
      city: 'Betul',
      state: 'Madhya Pradesh',
      pincode: '460001',
    },
    phone: '7223873223',
    whatsapp: '9713883523',
    drugLicenceNo: 'PLACEHOLDER-DL-RAMBHA',
    gstin: 'PLACEHOLDER-GSTIN-RAMBHA',
    timings: '9:00 AM – 8:00 PM',
    pharmacistDetails: {
      name: 'Placeholder Pharmacist',
      registrationNo: 'PLACEHOLDER-REG-02',
      phone: '9000000012',
    },
    deliveryArea: {
      pincodes: ['460001'],
      radiusKm: 5,
      description: 'Rambha & nearby Betul area',
    },
  },
  {
    name: 'Shree Shyam Medical Store (Chandu)',
    code: 'SHREE_SHYAM_CHANDU',
    address: {
      line1: 'Chandu',
      city: 'Betul',
      state: 'Madhya Pradesh',
      pincode: '460001',
    },
    phone: '7898270204',
    whatsapp: '7898270204',
    drugLicenceNo: 'PLACEHOLDER-DL-CHANDU',
    gstin: 'PLACEHOLDER-GSTIN-CHANDU',
    timings: '9:00 AM – 8:00 PM',
    pharmacistDetails: {
      name: 'Placeholder Pharmacist',
      registrationNo: 'PLACEHOLDER-REG-03',
      phone: '9000000013',
    },
    deliveryArea: {
      pincodes: ['460001'],
      radiusKm: 5,
      description: 'Chandu & nearby Betul area',
    },
  },
];

const runSeed = async () => {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run fake seed script in production');
  }

  await connectDB();

  const storeMap = {};
  for (const storeData of SEED_STORES) {
    const store = await Store.findOneAndUpdate(
      { code: storeData.code },
      { $setOnInsert: storeData },
      { upsert: true, new: true }
    );
    storeMap[store.code] = store._id;
  }

  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'SeedPass@123';
  const passwordHash = await bcrypt.hash(defaultPassword, 12);

  const fakeUsers = [
    {
      name: 'Demo Owner',
      email: 'owner@medical.test',
      phone: '9000000001',
      role: ROLES.OWNER,
      assignedStores: [],
    },
    {
      name: 'Demo Pharmacist',
      email: 'pharmacist@medical.test',
      phone: '9000000002',
      role: ROLES.PHARMACIST,
      assignedStores: [
        storeMap.POOJA_CHICHOLIDHANA,
        storeMap.POOJA_RAMBHA,
      ],
    },
    {
      name: 'Demo Staff',
      email: 'staff@medical.test',
      phone: '9000000003',
      role: ROLES.STAFF,
      assignedStores: [storeMap.POOJA_RAMBHA],
    },
    {
      name: 'Demo Delivery',
      email: 'delivery@medical.test',
      phone: '9000000004',
      role: ROLES.DELIVERY,
      assignedStores: [storeMap.SHREE_SHYAM_CHANDU],
    },
    {
      name: 'Demo Customer',
      email: 'customer@medical.test',
      phone: '9000000005',
      role: ROLES.CUSTOMER,
      assignedStores: [],
    },
  ];

  for (const userData of fakeUsers) {
    await User.findOneAndUpdate(
      { email: userData.email },
      {
        $setOnInsert: {
          ...userData,
          passwordHash,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
  }

  logger.info(
    { stores: Object.keys(storeMap), users: fakeUsers.map((u) => u.email) },
    'Seed completed successfully'
  );
};

runSeed()
  .then(async () => {
    await disconnectDB();
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error({ err }, 'Seed failed');
    await disconnectDB();
    process.exit(1);
  });
