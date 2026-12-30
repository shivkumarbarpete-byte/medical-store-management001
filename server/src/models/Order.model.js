const mongoose = require('mongoose');

const ORDER_STATUSES = Object.freeze({
  PLACED: 'PLACED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  PACKED: 'PACKED',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [ORDER_STATUSES.PLACED]: [
    ORDER_STATUSES.APPROVED,
    ORDER_STATUSES.REJECTED,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.APPROVED]: [
    ORDER_STATUSES.PACKED,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.PACKED]: [
    ORDER_STATUSES.OUT_FOR_DELIVERY,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.OUT_FOR_DELIVERY]: [
    ORDER_STATUSES.DELIVERED,
    ORDER_STATUSES.CANCELLED,
  ],
  [ORDER_STATUSES.DELIVERED]: [ORDER_STATUSES.REFUNDED],
  [ORDER_STATUSES.CANCELLED]: [ORDER_STATUSES.REFUNDED],
  [ORDER_STATUSES.REJECTED]: [],
  [ORDER_STATUSES.REFUNDED]: [],
});

const orderItemSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    medicineName: { type: String, required: true },
    schedule: { type: String, required: true },
    prescriptionRequired: { type: Boolean, default: false },
    quantity: { type: Number, required: true, min: 1 },
    mrp: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const reservedBatchSchema = new mongoose.Schema(
  {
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
    batchNo: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    mrp: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    prescriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Prescription',
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(ORDER_STATUSES),
      default: ORDER_STATUSES.PLACED,
    },
    isRequestOnly: {
      type: Boolean,
      default: false,
    },
    paymentMethod: {
      type: String,
      enum: ['ONLINE', 'COD', 'REQUEST_ONLY'],
      default: 'COD',
    },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'NOT_REQUIRED'],
      default: 'PENDING',
    },
    deliveryAddress: {
      line1: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: 'Betul' },
      pincode: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },
    items: {
      type: [orderItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
    reservedBatches: {
      type: [reservedBatchSchema],
      default: [],
    },
    reservationExpiresAt: {
      type: Date,
      default: null,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    deliveryPersonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    deliveryOtpHash: {
      type: String,
      select: false,
      default: null,
    },
    deliveryOtpCipher: {
      type: String,
      select: false,
      default: null,
    },
    deliveryOtpAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    deliveryOtpExpiresAt: {
      type: Date,
      default: null,
    },
    codCollectedAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    codCollectedAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: String, default: '' },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

orderSchema.index({ storeId: 1, status: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ status: 1, reservationExpiresAt: 1 });
orderSchema.index({ deliveryPersonId: 1, status: 1, createdAt: -1 });

const Order = mongoose.model('Order', orderSchema);

module.exports = { Order, ORDER_STATUSES, ALLOWED_TRANSITIONS };
