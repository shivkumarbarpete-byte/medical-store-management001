const purchaseService = require('../services/purchase.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const createPurchase = async (req, res, next) => {
  try {
    const purchase = await purchaseService.createPurchase({
      storeId: req.params.storeId,
      ...req.body,
      actor: req.user,
      meta: getMeta(req),
    });
    res.status(201).json({ success: true, purchase });
  } catch (err) {
    next(err);
  }
};

const listPurchases = async (req, res, next) => {
  try {
    const result = await purchaseService.listPurchases({
      storeId: req.params.storeId,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createPurchase,
  listPurchases,
};
