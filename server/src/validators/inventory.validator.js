const { z } = require('zod');
const { MOVEMENT_TYPES } = require('../models/StockMovement.model');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const storeIdParamSchema = z.object({
  storeId: objectIdSchema,
});

const listBatchesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  medicineId: objectIdSchema.optional(),
  includeZero: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const listMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  medicineId: objectIdSchema.optional(),
  type: z.enum(Object.values(MOVEMENT_TYPES)).optional(),
});

module.exports = {
  storeIdParamSchema,
  listBatchesQuerySchema,
  listMovementsQuerySchema,
};
