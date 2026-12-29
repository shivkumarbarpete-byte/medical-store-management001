const bcrypt = require('bcryptjs');
const { User, ROLES } = require('../models/User.model');
const Store = require('../models/Store.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');

const BCRYPT_ROUNDS = 12;

const verifyStoresExist = async (storeIds) => {
  const uniqueIds = [...new Set(storeIds.map(String))];
  const count = await Store.countDocuments({ _id: { $in: uniqueIds } });
  if (count !== uniqueIds.length) {
    throw new ApiError(400, 'One or more assigned stores do not exist');
  }
  return uniqueIds;
};

const createStaffUser = async ({
  name,
  email,
  phone,
  password,
  role,
  assignedStores,
  actor,
  meta,
}) => {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'Email is already registered');
  }

  const validStoreIds = await verifyStoresExist(assignedStores);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const user = await User.create({
    name,
    email,
    phone,
    passwordHash,
    role,
    assignedStores: validStoreIds,
  });

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'STAFF_CREATED',
    targetModel: 'User',
    targetId: user._id,
    metadata: { role, assignedStores: validStoreIds },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return User.findById(user._id).populate('assignedStores', 'name code timings');
};

const listStaffUsers = async ({ page = 1, limit = 20, role, storeId }) => {
  const filter = {
    role: role || { $in: [ROLES.PHARMACIST, ROLES.STAFF, ROLES.DELIVERY] },
  };

  if (storeId) {
    filter.assignedStores = storeId;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    User.find(filter)
      .populate('assignedStores', 'name code timings')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

const updateStaffUser = async (userId, updates, actor, meta) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'Staff user not found');
  }

  if (user.role === ROLES.OWNER || user.role === ROLES.CUSTOMER) {
    throw new ApiError(400, 'Only Pharmacist, Staff, or Delivery accounts can be modified here');
  }

  if (updates.assignedStores) {
    updates.assignedStores = await verifyStoresExist(updates.assignedStores);
  }

  Object.assign(user, updates);
  await user.save();

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'STAFF_UPDATED',
    targetModel: 'User',
    targetId: user._id,
    metadata: { updatedFields: Object.keys(updates) },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return User.findById(user._id).populate('assignedStores', 'name code timings');
};

module.exports = {
  createStaffUser,
  listStaffUsers,
  updateStaffUser,
};
