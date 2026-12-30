const express = require('express');
const deliveryController = require('../controllers/delivery.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { requireBranchAccess } = require('../middlewares/branch.middleware');
const { ROLES } = require('../models/User.model');
const {
  storeIdParamSchema,
  storeOrderParamSchema,
  deliveryOrderParamSchema,
  assignDeliverySchema,
  confirmDeliverySchema,
  listDeliveriesQuerySchema,
} = require('../validators/delivery.validator');

const storeDeliveryRouter = express.Router({ mergeParams: true });
storeDeliveryRouter.use(
  requireAuth,
  validate({ params: storeIdParamSchema }),
  requireBranchAccess('params', 'storeId')
);

storeDeliveryRouter.get(
  '/delivery-persons',
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  deliveryController.listBranchDeliveryPersons
);

storeDeliveryRouter.post(
  '/orders/:orderId/assign-delivery',
  requireRole(ROLES.OWNER, ROLES.STAFF),
  validate({ params: storeOrderParamSchema, body: assignDeliverySchema }),
  deliveryController.assignDeliveryPerson
);

const deliveryPersonRouter = express.Router();
deliveryPersonRouter.use(requireAuth, requireRole(ROLES.DELIVERY));

deliveryPersonRouter.get(
  '/my',
  validate({ query: listDeliveriesQuerySchema }),
  deliveryController.listMyDeliveries
);

deliveryPersonRouter.post(
  '/:orderId/confirm',
  validate({ params: deliveryOrderParamSchema, body: confirmDeliverySchema }),
  deliveryController.confirmDelivery
);

module.exports = {
  storeDeliveryRouter,
  deliveryPersonRouter,
};
