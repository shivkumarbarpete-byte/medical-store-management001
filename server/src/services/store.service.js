const Store = require('../models/Store.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');

const listPublicStores = async () => {
  return Store.find({ isActive: true })
    .select(
      'name code address phone whatsapp timings deliveryArea onlinePaymentEnabled deliveryEnabled'
    )
    .sort({ name: 1 });
};

const getStoreById = async (storeId) => {
  const store = await Store.findById(storeId);
  if (!store) {
    throw new ApiError(404, 'Store not found');
  }
  return store;
};

const updateStore = async (storeId, updates, actor, meta) => {
  const store = await Store.findById(storeId);
  if (!store) {
    throw new ApiError(404, 'Store not found');
  }

  if (updates.address) {
    store.address = { ...store.address.toObject(), ...updates.address };
    delete updates.address;
  }
  if (updates.pharmacistDetails) {
    store.pharmacistDetails = {
      ...store.pharmacistDetails.toObject(),
      ...updates.pharmacistDetails,
    };
    delete updates.pharmacistDetails;
  }
  if (updates.deliveryArea) {
    store.deliveryArea = {
      ...store.deliveryArea.toObject(),
      ...updates.deliveryArea,
    };
    delete updates.deliveryArea;
  }

  Object.assign(store, updates);
  await store.save();

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    storeId: store._id,
    action: 'STORE_UPDATED',
    targetModel: 'Store',
    targetId: store._id,
    metadata: { updatedFields: Object.keys(updates) },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return store;
};

module.exports = {
  listPublicStores,
  getStoreById,
  updateStore,
};
