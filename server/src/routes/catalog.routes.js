const express = require('express');
const catalogController = require('../controllers/catalog.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { ROLES } = require('../models/User.model');
const {
  idParamSchema,
  updateTaxScheduleSchema,
  createMedicineSchema,
  updateMedicineSchema,
  listMedicinesQuerySchema,
  createSupplierSchema,
  updateSupplierSchema,
  listSuppliersQuerySchema,
} = require('../validators/catalog.validator');

const settingsRouter = express.Router();
settingsRouter.get('/tax-schedules', requireAuth, catalogController.getTaxScheduleConfig);
settingsRouter.patch(
  '/tax-schedules',
  requireAuth,
  requireRole(ROLES.OWNER),
  validate({ body: updateTaxScheduleSchema }),
  catalogController.updateTaxScheduleConfig
);

const medicineRouter = express.Router();
medicineRouter.get(
  '/',
  validate({ query: listMedicinesQuerySchema }),
  catalogController.listMedicines
);
medicineRouter.post(
  '/',
  requireAuth,
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ body: createMedicineSchema }),
  catalogController.createMedicine
);
medicineRouter.patch(
  '/:id',
  requireAuth,
  requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF),
  validate({ params: idParamSchema, body: updateMedicineSchema }),
  catalogController.updateMedicine
);

const supplierRouter = express.Router();
supplierRouter.use(requireAuth, requireRole(ROLES.OWNER, ROLES.PHARMACIST, ROLES.STAFF));
supplierRouter.get(
  '/',
  validate({ query: listSuppliersQuerySchema }),
  catalogController.listSuppliers
);
supplierRouter.post(
  '/',
  validate({ body: createSupplierSchema }),
  catalogController.createSupplier
);
supplierRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateSupplierSchema }),
  catalogController.updateSupplier
);

module.exports = {
  settingsRouter,
  medicineRouter,
  supplierRouter,
};
