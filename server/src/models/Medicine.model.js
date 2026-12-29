const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    salt: {
      type: String,
      required: true,
      trim: true,
    },
    manufacturer: {
      type: String,
      required: true,
      trim: true,
    },
    form: {
      type: String,
      required: true,
      trim: true,
    },
    strength: {
      type: String,
      trim: true,
      default: '',
    },
    barcode: {
      type: String,
      trim: true,
      default: undefined,
    },
    hsnCode: {
      type: String,
      required: true,
      trim: true,
    },
    gstRate: {
      type: Number,
      required: true,
      min: 0,
      max: 28,
    },
    schedule: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: 'NONE',
    },
    prescriptionRequired: {
      type: Boolean,
      default: false,
    },
    reorderLevel: {
      type: Number,
      default: 10,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

medicineSchema.index({ name: 'text', salt: 'text', manufacturer: 'text' });
medicineSchema.index({ barcode: 1 }, { unique: true, sparse: true });
medicineSchema.index({ schedule: 1 });
medicineSchema.index({ isActive: 1, name: 1 });

const Medicine = mongoose.model('Medicine', medicineSchema);

module.exports = Medicine;
