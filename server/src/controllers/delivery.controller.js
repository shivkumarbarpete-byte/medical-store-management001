const deliveryService = require('../services/delivery.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const listBranchDeliveryPersons = async (req, res, next) => {
  try {
    const deliveryPersons = await deliveryService.listBranchDeliveryPersons(
      req.params.storeId
    );
    res.status(200).json({ success: true, deliveryPersons });
  } catch (err) {
    next(err);
  }
};

const assignDeliveryPerson = async (req, res, next) => {
  try {
    const order = await deliveryService.assignDeliveryPerson({
      storeId: req.params.storeId,
      orderId: req.params.orderId,
      deliveryPersonId: req.body.deliveryPersonId,
      actor: req.user,
      meta: getMeta(req),
    });
    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

const listMyDeliveries = async (req, res, next) => {
  try {
    const result = await deliveryService.listMyDeliveries({
      deliveryPersonId: req.user._id,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const confirmDelivery = async (req, res, next) => {
  try {
    const order = await deliveryService.confirmDeliveryWithOtp({
      orderId: req.params.orderId,
      deliveryPersonId: req.user._id,
      otp: req.body.otp,
      codCollectedAmount: req.body.codCollectedAmount,
      meta: getMeta(req),
    });
    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listBranchDeliveryPersons,
  assignDeliveryPerson,
  listMyDeliveries,
  confirmDelivery,
};
