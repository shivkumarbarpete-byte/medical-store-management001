const express = require('express');
const inventoryController = require('../controllers/inventory.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { requireBranchAccess } = require('../middlewares/branch.middleware');
const { ROLES } = require('../models/User.model');
const {
  storeIdParamSchema,
  listBatchesQuerySchema,
  listMovementsQuerySchema,
} = require('../validators/inventory.validator');

const router = express.Router({ mergeParams: true });

router.use(
  requireAuth,
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ params: storeIdParamSchema }),
  requireBranchAccess('params', 'storeId')
);

router.get(
  '/batches',
  validate({ query: listBatchesQuerySchema }),
  inventoryController.listBatches
);

router.get(
  '/stock-movements',
  validate({ query: listMovementsQuerySchema }),
  inventoryController.listStockMovements
);

router.get('/alerts', inventoryController.getAlerts);

module.exports = router;
