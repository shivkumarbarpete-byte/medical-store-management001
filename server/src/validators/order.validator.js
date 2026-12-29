const { z } = require('zod');
const { ORDER_STATUSES } = require('../models/Order.model');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const orderIdParamSchema = z.object({
  orderId: objectIdSchema,
});

const storeOrderParamSchema = z.object({
  storeId: objectIdSchema,
  orderId: objectIdSchema,
});

const storeIdParamSchema = z.object({
  storeId: objectIdSchema,
});

const placeOrderSchema = z.object({
  storeId: objectIdSchema,
  prescriptionId: objectIdSchema.nullable().optional(),
  paymentMethod: z.enum(['ONLINE', 'COD']).default('COD'),
  deliveryAddress: z
    .object({
      line1: z.string().trim().max(250).optional().default(''),
      city: z.string().trim().max(80).optional().default('Betul'),
      pincode: z.string().trim().max(10).optional().default(''),
      phone: z.string().trim().max(15).optional().default(''),
    })
    .optional()
    .default({}),
  items: z
    .array(
      z.object({
        medicineId: objectIdSchema,
        quantity: z.number().int().min(1),
      })
    )
    .min(1, 'Cart cannot be empty'),
});

const transitionOrderSchema = z.object({
  status: z.enum(Object.values(ORDER_STATUSES)),
  reason: z.string().trim().max(300).optional().default(''),
});

const cancelOrderSchema = z.object({
  reason: z.string().trim().max(300).optional().default('Customer cancelled'),
});

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(Object.values(ORDER_STATUSES)).optional(),
});

module.exports = {
  orderIdParamSchema,
  storeOrderParamSchema,
  storeIdParamSchema,
  placeOrderSchema,
  transitionOrderSchema,
  cancelOrderSchema,
  listOrdersQuerySchema,
};
