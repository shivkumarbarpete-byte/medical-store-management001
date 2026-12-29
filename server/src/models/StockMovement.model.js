const mongoose = require('mongoose');

const MOVEMENT_TYPES = Object.freeze({
  PURCHASE: 'PURCHASE',
  COUNTER_SALE: 'COUNTER_SALE',
  ONLINE_RESERVE: 'ONLINE_RESERVE',
  ONLINE_RELEASE: 'ONLINE_RELEASE',
  ONLINE_DISPATCH: 'ONLINE_DISPATCH',
  RETURN_QUARANTINE: 'RETURN_QUARANTINE',
  QUARANTINE_RESTOCK: 'QUARANTINE_RESTOCK',
  QUARANTINE_DISCARD: 'QUARANTINE_DISCARD',
  ADJUSTMENT: 'ADJUSTMENT',
});

const stockMovementSchema = new mongoose.Schema(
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
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: true,
    },
    type: {
      type: String,
      enum: Object.values(MOVEMENT_TYPES),
      required: true,
    },
    quantityDelta: {
      type: Number,
      required: true,
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    referenceModel: {
      type: String,
      default: null,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

stockMovementSchema.index({ storeId: 1, createdAt: -1 });
stockMovementSchema.index({ storeId: 1, medicineId: 1, createdAt: -1 });
stockMovementSchema.index({ batchId: 1, createdAt: -1 });

const StockMovement = mongoose.model('StockMovement', stockMovementSchema);

module.exports = { StockMovement, MOVEMENT_TYPES };
