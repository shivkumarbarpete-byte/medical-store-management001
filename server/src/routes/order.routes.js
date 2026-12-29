const express = require('express');
const orderController = require('../controllers/order.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { requireBranchAccess } = require('../middlewares/branch.middleware');
const { ROLES } = require('../models/User.model');
const {
  orderIdParamSchema,
  storeOrderParamSchema,
  storeIdParamSchema,
  placeOrderSchema,
  transitionOrderSchema,
  cancelOrderSchema,
  listOrdersQuerySchema,
} = require('../validators/order.validator');

const customerOrderRouter = express.Router();
customerOrderRouter.use(requireAuth);

customerOrderRouter.post(
  '/',
  requireRole(ROLES.CUSTOMER),
  validate({ body: placeOrderSchema }),
  orderController.placeOrder
);

customerOrderRouter.get(
  '/my',
  requireRole(ROLES.CUSTOMER),
  validate({ query: listOrdersQuerySchema }),
  orderController.listMyOrders
);

customerOrderRouter.get(
  '/:orderId',
  validate({ params: orderIdParamSchema }),
  orderController.getOrder
);

customerOrderRouter.post(
  '/:orderId/cancel',
  requireRole(ROLES.CUSTOMER),
  validate({ params: orderIdParamSchema, body: cancelOrderSchema }),
  orderController.cancelMyOrder
);

const storeOrderRouter = express.Router({ mergeParams: true });
storeOrderRouter.use(
  requireAuth,
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ params: storeIdParamSchema }),
  requireBranchAccess('params', 'storeId')
);

storeOrderRouter.get(
  '/',
  validate({ query: listOrdersQuerySchema }),
  orderController.listStoreOrders
);

storeOrderRouter.patch(
  '/:orderId/status',
  validate({ params: storeOrderParamSchema, body: transitionOrderSchema }),
  orderController.transitionStoreOrder
);

storeOrderRouter.post('/release-expired', orderController.releaseExpired);

module.exports = {
  customerOrderRouter,
  storeOrderRouter,
};
