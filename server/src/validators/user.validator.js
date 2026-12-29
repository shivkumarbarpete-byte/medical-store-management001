const { z } = require('zod');
const { ROLES } = require('../models/User.model');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const STAFF_ROLE_ENUM = z.enum([ROLES.PHARMACIST, ROLES.STAFF, ROLES.DELIVERY]);

const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Invalid 10-digit Indian mobile number'),
  password: z.string().min(8).max(100),
  role: STAFF_ROLE_ENUM,
  assignedStores: z
    .array(objectIdSchema)
    .min(1, 'At least one branch must be assigned'),
});

const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  role: STAFF_ROLE_ENUM.optional(),
  assignedStores: z.array(objectIdSchema).min(1).optional(),
  isActive: z.boolean().optional(),
});

const staffIdParamSchema = z.object({
  id: objectIdSchema,
});

const listStaffQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: STAFF_ROLE_ENUM.optional(),
  storeId: objectIdSchema.optional(),
});

module.exports = {
  createStaffSchema,
  updateStaffSchema,
  staffIdParamSchema,
  listStaffQuerySchema,
};
