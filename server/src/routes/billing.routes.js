const express = require('express');
const billingController = require('../controllers/billing.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { requireBranchAccess } = require('../middlewares/branch.middleware');
const { ROLES } = require('../models/User.model');
const {
  storeIdParamSchema,
  invoiceIdParamSchema,
  createCounterBillSchema,
  paginationQuerySchema,
} = require('../validators/billing.validator');

const router = express.Router({ mergeParams: true });

router.use(
  requireAuth,
  validate({ params: storeIdParamSchema }),
  requireBranchAccess('params', 'storeId')
);

router.post(
  '/billing',
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ body: createCounterBillSchema }),
  billingController.createCounterBill
);

router.get(
  '/invoices',
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ query: paginationQuerySchema }),
  billingController.listInvoices
);

router.get(
  '/invoices/:invoiceId',
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ params: invoiceIdParamSchema }),
  billingController.getInvoice
);

router.get(
  '/h1-register',
  requireRole(ROLES.OWNER, ROLES.PHARMACIST),
  validate({ query: paginationQuerySchema }),
  billingController.listH1Register
);

module.exports = router;
