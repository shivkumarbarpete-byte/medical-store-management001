const express = require('express');
const storeController = require('../controllers/store.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { requireBranchAccess } = require('../middlewares/branch.middleware');
const { ROLES } = require('../models/User.model');
const {
  storeIdParamSchema,
  updateStoreSchema,
} = require('../validators/store.validator');

const router = express.Router();

// Public store listing for customers / branch selector
router.get('/', storeController.listStores);

// Branch-scoped store details (Owner sees all; staff sees only assignedStores)
router.get(
  '/:storeId',
  requireAuth,
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF, ROLES.DELIVERY),
  validate({ params: storeIdParamSchema }),
  requireBranchAccess('params', 'storeId'),
  storeController.getStore
);

// Only Owner can edit store settings (licence no., GSTIN, timings, online toggles)
router.patch(
  '/:storeId',
  requireAuth,
  requireRole(ROLES.OWNER),
  validate({ params: storeIdParamSchema, body: updateStoreSchema }),
  storeController.updateStore
);

module.exports = router;
