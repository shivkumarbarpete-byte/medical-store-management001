const inventoryService = require('../services/inventory.service');

const listBatches = async (req, res, next) => {
  try {
    const result = await inventoryService.listBatches({
      storeId: req.params.storeId,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const listStockMovements = async (req, res, next) => {
  try {
    const result = await inventoryService.listStockMovements({
      storeId: req.params.storeId,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const getAlerts = async (req, res, next) => {
  try {
    const alerts = await inventoryService.getStoreAlerts(req.params.storeId);
    res.status(200).json({ success: true, alerts });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listBatches,
  listStockMovements,
  getAlerts,
};
