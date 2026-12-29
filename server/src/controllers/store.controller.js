const storeService = require('../services/store.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const listStores = async (_req, res, next) => {
  try {
    const stores = await storeService.listPublicStores();
    res.status(200).json({ success: true, stores });
  } catch (err) {
    next(err);
  }
};

const getStore = async (req, res, next) => {
  try {
    const store = await storeService.getStoreById(req.params.storeId);
    res.status(200).json({ success: true, store });
  } catch (err) {
    next(err);
  }
};

const updateStore = async (req, res, next) => {
  try {
    const store = await storeService.updateStore(
      req.params.storeId,
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(200).json({ success: true, store });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listStores,
  getStore,
  updateStore,
};
