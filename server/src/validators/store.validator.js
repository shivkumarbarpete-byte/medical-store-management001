const { z } = require('zod');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid storeId format');

const storeIdParamSchema = z.object({
  storeId: objectIdSchema,
});

const updateStoreSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  address: z
    .object({
      line1: z.string().trim().min(2).max(200).optional(),
      city: z.string().trim().min(2).max(80).optional(),
      state: z.string().trim().min(2).max(80).optional(),
      pincode: z.string().trim().max(10).optional(),
    })
    .optional(),
  phone: z.string().trim().min(10).max(15).optional(),
  whatsapp: z.string().trim().max(15).optional(),
  drugLicenceNo: z.string().trim().min(3).max(80).optional(),
  gstin: z.string().trim().min(3).max(30).optional(),
  timings: z.string().trim().min(2).max(80).optional(),
  pharmacistDetails: z
    .object({
      name: z.string().trim().max(100).optional(),
      registrationNo: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(15).optional(),
    })
    .optional(),
  deliveryArea: z
    .object({
      pincodes: z.array(z.string().trim()).optional(),
      radiusKm: z.number().min(0).max(100).optional(),
      description: z.string().trim().max(250).optional(),
    })
    .optional(),
  onlinePaymentEnabled: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

module.exports = {
  storeIdParamSchema,
  updateStoreSchema,
};
