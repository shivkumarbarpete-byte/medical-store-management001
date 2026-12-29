const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    medicineName: { type: String, required: true },
    hsnCode: { type: String, required: true },
    schedule: { type: String, required: true },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Batch',
      required: true,
    },
    batchNo: { type: String, required: true },
    expiryDate: { type: Date, required: true },
    quantity: { type: Number, required: true, min: 1 },
    mrp: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0 },
    cgstAmount: { type: Number, required: true, min: 0 },
    sgstAmount: { type: Number, required: true, min: 0 },
    gstAmount: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    source: {
      type: String,
      enum: ['COUNTER', 'ONLINE'],
      default: 'COUNTER',
    },
    storeSnapshot: {
      name: { type: String, required: true },
      address: { type: String, required: true },
      phone: { type: String, required: true },
      drugLicenceNo: { type: String, required: true },
      gstin: { type: String, required: true },
    },
    customerName: {
      type: String,
      trim: true,
      default: 'Walk-in Customer',
    },
    customerPhone: {
      type: String,
      trim: true,
      default: '',
    },
    prescriptionInfo: {
      prescriberName: { type: String, trim: true, default: '' },
      prescriberAddress: { type: String, trim: true, default: '' },
      patientName: { type: String, trim: true, default: '' },
      verifiedByPharmacistId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
    },
    items: {
      type: [invoiceItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
    totalTaxable: { type: Number, required: true, min: 0 },
    totalGst: { type: Number, required: true, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paymentMode: {
      type: String,
      enum: ['CASH', 'UPI', 'CARD', 'ONLINE'],
      default: 'CASH',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

invoiceSchema.index({ storeId: 1, createdAt: -1 });

const Invoice = mongoose.model('Invoice', invoiceSchema);

module.exports = Invoice;
