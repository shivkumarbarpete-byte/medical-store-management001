const mongoose = require('mongoose');

const batchSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
    },
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    batchNo: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    mfgDate: {
      type: Date,
      required: true,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    mrp: {
      type: Number,
      required: true,
      min: 0,
    },
    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    // Physical stock on shelf (never negative)
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    // Stock reserved for approved online orders (counter billing cannot consume this)
    reservedQuantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    // Returned stock awaiting pharmacist inspection
    quarantinedQuantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Unique batch per medicine per store
batchSchema.index({ storeId: 1, medicineId: 1, batchNo: 1 }, { unique: true });
// FEFO selection index (earliest expiry first)
batchSchema.index({ storeId: 1, medicineId: 1, expiryDate: 1 });
// Expiry alerts index (90/60/30 days)
batchSchema.index({ storeId: 1, expiryDate: 1, quantity: 1 });

const Batch = mongoose.model('Batch', batchSchema);

module.exports = Batch;
