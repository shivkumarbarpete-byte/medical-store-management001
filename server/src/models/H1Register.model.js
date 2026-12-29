const mongoose = require('mongoose');

const h1RegisterSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
    },
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
    },
    batchNo: {
      type: String,
      required: true,
      trim: true,
    },
    prescriberName: {
      type: String,
      required: true,
      trim: true,
    },
    prescriberAddress: {
      type: String,
      required: true,
      trim: true,
    },
    patientName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    dispensedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    // Compliance: retain at least 3 years
    retainUntil: {
      type: Date,
      required: true,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

h1RegisterSchema.index({ storeId: 1, dispensedAt: -1 });
h1RegisterSchema.index({ medicineId: 1, dispensedAt: -1 });
h1RegisterSchema.index({ retainUntil: 1 });

const H1Register = mongoose.model('H1Register', h1RegisterSchema);

module.exports = H1Register;
