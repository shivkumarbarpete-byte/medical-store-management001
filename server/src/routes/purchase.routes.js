const express = require('express');
const purchaseController = require('../controllers/purchase.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { requireBranchAccess } = require('../middlewares/branch.middleware');
const { ROLES } = require('../models/User.model');
const {
  storeIdParamSchema,
  createPurchaseSchema,
  listPurchasesQuerySchema,
} = require('../validators/purchase.validator');

const router = express.Router({ mergeParams: true });

router.use(
  requireAuth,
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ params: storeIdParamSchema }),
  requireBranchAccess('params', 'storeId')
);

router.get(
  '/',
  validate({ query: listPurchasesQuerySchema }),
  purchaseController.listPurchases
);

router.post(
  '/',
  validate({ body: createPurchaseSchema }),
  purchaseController.createPurchase
);

module.exports = router;
