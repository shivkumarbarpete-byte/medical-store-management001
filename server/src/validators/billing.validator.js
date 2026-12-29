const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const storeIdParamSchema = z.object({
  storeId: objectIdSchema,
});

const invoiceIdParamSchema = z.object({
  storeId: objectIdSchema,
  invoiceId: objectIdSchema,
});

const billItemSchema = z
  .object({
    medicineId: objectIdSchema.optional(),
    barcode: z.string().trim().min(1).optional(),
    quantity: z.number().int().min(1),
  })
  .refine((item) => Boolean(item.medicineId || item.barcode), {
    message: 'Either medicineId or barcode is required',
  });

const createCounterBillSchema = z.object({
  customerName: z.string().trim().max(120).optional().default('Walk-in Customer'),
  customerPhone: z.string().trim().max(15).optional().default(''),
  paymentMode: z.enum(['CASH', 'UPI', 'CARD']).default('CASH'),
  verifiedByPharmacistId: objectIdSchema.optional(),
  prescriptionInfo: z
    .object({
      prescriberName: z.string().trim().max(120).optional().default(''),
      prescriberAddress: z.string().trim().max(250).optional().default(''),
      patientName: z.string().trim().max(120).optional().default(''),
    })
    .optional(),
  items: z.array(billItemSchema).min(1, 'At least one item is required'),
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  storeIdParamSchema,
  invoiceIdParamSchema,
  createCounterBillSchema,
  paginationQuerySchema,
};
