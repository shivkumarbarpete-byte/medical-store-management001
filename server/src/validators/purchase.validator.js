const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

const storeIdParamSchema = z.object({
  storeId: objectIdSchema,
});

const purchaseItemSchema = z
  .object({
    medicineId: objectIdSchema,
    batchNo: z.string().trim().min(1).max(60).toUpperCase(),
    mfgDate: z.coerce.date(),
    expiryDate: z.coerce.date(),
    quantity: z.number().int().min(1),
    purchasePrice: z.number().min(0),
    mrp: z.number().min(0),
  })
  .refine((item) => item.expiryDate > item.mfgDate, {
    message: 'expiryDate must be after mfgDate',
    path: ['expiryDate'],
  })
  .refine((item) => item.expiryDate > new Date(), {
    message: 'Cannot purchase an already expired batch',
    path: ['expiryDate'],
  });

const createPurchaseSchema = z.object({
  supplierId: objectIdSchema,
  invoiceNo: z.string().trim().min(1).max(80).toUpperCase(),
  invoiceDate: z.coerce.date(),
  paidAmount: z.number().min(0).default(0),
  items: z.array(purchaseItemSchema).min(1, 'At least one item is required'),
});

const listPurchasesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  supplierId: objectIdSchema.optional(),
});

module.exports = {
  storeIdParamSchema,
  createPurchaseSchema,
  listPurchasesQuerySchema,
};
