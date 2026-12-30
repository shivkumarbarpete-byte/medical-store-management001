const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const storeIdParamSchema = z.object({
  storeId: objectIdSchema,
});

const storeOrderParamSchema = z.object({
  storeId: objectIdSchema,
  orderId: objectIdSchema,
});

const deliveryOrderParamSchema = z.object({
  orderId: objectIdSchema,
});

const assignDeliverySchema = z.object({
  deliveryPersonId: objectIdSchema,
});

const confirmDeliverySchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit number'),
  codCollectedAmount: z.coerce.number().min(0).optional(),
});

const listDeliveriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  storeIdParamSchema,
  storeOrderParamSchema,
  deliveryOrderParamSchema,
  assignDeliverySchema,
  confirmDeliverySchema,
  listDeliveriesQuerySchema,
};
