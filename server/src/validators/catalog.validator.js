const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const idParamSchema = z.object({ id: objectIdSchema });

const scheduleRuleSchema = z.object({
  code: z.string().trim().min(1).max(10).toUpperCase(),
  label: z.string().trim().min(2).max(120),
  prescriptionRequired: z.boolean(),
  onlineOrderBlocked: z.boolean(),
  h1RegisterRequired: z.boolean(),
  minRetentionYears: z.number().int().min(0).max(20),
});

const updateTaxScheduleSchema = z.object({
  gstRates: z.array(z.number().min(0).max(28)).min(1).optional(),
  schedules: z.array(scheduleRuleSchema).min(1).optional(),
});

const createMedicineSchema = z.object({
  name: z.string().trim().min(2).max(150),
  salt: z.string().trim().min(2).max(200),
  manufacturer: z.string().trim().min(2).max(120),
  form: z.string().trim().min(2).max(60),
  strength: z.string().trim().max(60).optional().default(''),
  barcode: z.string().trim().min(3).max(80).optional(),
  hsnCode: z.string().trim().min(2).max(20),
  gstRate: z.number().min(0).max(28),
  schedule: z.string().trim().min(1).max(10).toUpperCase().default('NONE'),
  prescriptionRequired: z.boolean().optional(),
  reorderLevel: z.number().int().min(0).default(10),
});

const updateMedicineSchema = createMedicineSchema.partial().extend({
  isActive: z.boolean().optional(),
});

const listMedicinesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().optional(),
  schedule: z.string().trim().toUpperCase().optional(),
});

const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(150),
  phone: z.string().trim().min(10).max(15),
  email: z.string().trim().email().toLowerCase().optional().or(z.literal('')),
  gstin: z.string().trim().max(30).toUpperCase().optional().default(''),
  drugLicenceNo: z.string().trim().max(80).optional().default(''),
  address: z.string().trim().max(250).optional().default(''),
});

const updateSupplierSchema = createSupplierSchema.partial().extend({
  isActive: z.boolean().optional(),
});

const listSuppliersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().optional(),
});

module.exports = {
  idParamSchema,
  updateTaxScheduleSchema,
  createMedicineSchema,
  updateMedicineSchema,
  listMedicinesQuerySchema,
  createSupplierSchema,
  updateSupplierSchema,
  listSuppliersQuerySchema,
};
