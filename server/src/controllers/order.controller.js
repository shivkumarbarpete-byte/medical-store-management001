const orderService = require('../services/order.service');
const { ORDER_STATUSES } = require('../models/Order.model');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const placeOrder = async (req, res, next) => {
  try {
    const order = await orderService.placeCustomerOrder({
      ...req.body,
      customerId: req.user._id,
      meta: getMeta(req),
    });
    res.status(201).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

const listMyOrders = async (req, res, next) => {
  try {
    const result = await orderService.listCustomerOrders({
      customerId: req.user._id,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const getOrder = async (req, res, next) => {
  try {
    const order = await orderService.getOrderById({
      orderId: req.params.orderId,
      actor: req.user,
    });
    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

const cancelMyOrder = async (req, res, next) => {
  try {
    const order = await orderService.transitionOrderStatus({
      orderId: req.params.orderId,
      targetStatus: ORDER_STATUSES.CANCELLED,
      reason: req.body.reason,
      actor: req.user,
      meta: getMeta(req),
    });
    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

const listStoreOrders = async (req, res, next) => {
  try {
    const result = await orderService.listStoreOrders({
      storeId: req.params.storeId,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const transitionStoreOrder = async (req, res, next) => {
  try {
    const order = await orderService.transitionOrderStatus({
      storeId: req.params.storeId,
      orderId: req.params.orderId,
      targetStatus: req.body.status,
      reason: req.body.reason,
      actor: req.user,
      meta: getMeta(req),
    });
    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
};

const releaseExpired = async (req, res, next) => {
  try {
    const result = await orderService.releaseExpiredReservations(req.user._id);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  placeOrder,
  listMyOrders,
  getOrder,
  cancelMyOrder,
  listStoreOrders,
  transitionStoreOrder,
  releaseExpired,
};
