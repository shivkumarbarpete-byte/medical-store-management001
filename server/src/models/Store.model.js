const mongoose = require('mongoose');

const storeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    address: {
      line1: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true, default: 'Betul' },
      state: { type: String, required: true, trim: true, default: 'Madhya Pradesh' },
      pincode: { type: String, trim: true, default: '' },
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    whatsapp: {
      type: String,
      trim: true,
      default: '',
    },
    // Clearly marked editable placeholders; Owner updates real values from settings
    drugLicenceNo: {
      type: String,
      required: true,
      trim: true,
    },
    gstin: {
      type: String,
      required: true,
      trim: true,
    },
    timings: {
      type: String,
      required: true,
      trim: true,
      default: 'TBD',
    },
    pharmacistDetails: {
      name: { type: String, trim: true, default: '' },
      registrationNo: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },
    deliveryArea: {
      pincodes: [{ type: String, trim: true }],
      radiusKm: { type: Number, min: 0, default: 5 },
      description: { type: String, trim: true, default: '' },
    },
    onlinePaymentEnabled: {
      type: Boolean,
      default: true,
    },
    deliveryEnabled: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

storeSchema.index({ isActive: 1 });

const Store = mongoose.model('Store', storeSchema);

module.exports = Store;
