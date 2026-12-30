const mongoose = require('mongoose');
const Store = require('../models/Store.model');
const { ROLES } = require('../models/User.model');
const TaxScheduleConfig = require('../models/TaxScheduleConfig.model');
const Medicine = require('../models/Medicine.model');
const Batch = require('../models/Batch.model');
const { StockMovement, MOVEMENT_TYPES } = require('../models/StockMovement.model');
const { Prescription, PRESCRIPTION_STATUSES } = require('../models/Prescription.model');
const { Order, ORDER_STATUSES, ALLOWED_TRANSITIONS } = require('../models/Order.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');
const { decryptOtp } = require('../utils/otpCrypto');

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
const RESERVATION_TTL_MS = 30 * 60 * 1000;

const generateOrderNumber = (storeCode) => {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${storeCode}-${ts}-${rand}`;
};

const placeCustomerOrder = async ({
  storeId,
  customerId,
  prescriptionId = null,
  paymentMethod = 'COD',
  deliveryAddress = {},
  items,
  meta,
}) => {
  const now = new Date();
  const [store, taxConfig] = await Promise.all([
    Store.findById(storeId),
    TaxScheduleConfig.getOrCreateConfig(),
  ]);

  if (!store || !store.isActive) {
    throw new ApiError(404, 'Store not found or inactive');
  }

  const isRequestOnly = !store.onlinePaymentEnabled && !store.deliveryEnabled;
  let finalPaymentMethod = paymentMethod;
  let paymentStatus = 'PENDING';

  if (isRequestOnly) {
    finalPaymentMethod = 'REQUEST_ONLY';
    paymentStatus = 'NOT_REQUIRED';
  } else if (paymentMethod === 'ONLINE' && !store.onlinePaymentEnabled) {
    throw new ApiError(400, 'Online payment is currently turned OFF for this store');
  }

  const scheduleMap = new Map(
    (taxConfig.schedules || []).map((s) => [s.code.toUpperCase(), s])
  );

  const orderItems = [];
  let needsPrescription = false;
  let totalAmount = 0;

  for (const reqItem of items) {
    const med = await Medicine.findOne({ _id: reqItem.medicineId, isActive: true });
    if (!med) {
      throw new ApiError(404, `Medicine not found: ${reqItem.medicineId}`);
    }

    const rule = scheduleMap.get(med.schedule) || {
      prescriptionRequired: med.prescriptionRequired,
      onlineOrderBlocked: med.schedule === 'X',
    };

    if (rule.onlineOrderBlocked || med.schedule === 'X') {
      throw new ApiError(400, `Schedule X medicine (${med.name}) cannot be ordered online`);
    }

    if (med.prescriptionRequired || rule.prescriptionRequired) {
      needsPrescription = true;
    }

    // Server calculates price from non-expired available batches
    const availableBatches = await Batch.find({
      storeId,
      medicineId: med._id,
      expiryDate: { $gt: now },
      $expr: { $gt: [{ $subtract: ['$quantity', '$reservedQuantity'] }, 0] },
    }).sort({ expiryDate: 1 });

    const totalAvail = availableBatches.reduce(
      (sum, b) => sum + (b.quantity - b.reservedQuantity),
      0
    );

    if (totalAvail < reqItem.quantity) {
      throw new ApiError(400, `Insufficient stock for ${med.name} at this branch`);
    }

    const mrp = availableBatches[0].mrp;
    const lineTotal = round2(mrp * reqItem.quantity);
    totalAmount = round2(totalAmount + lineTotal);

    orderItems.push({
      medicineId: med._id,
      medicineName: med.name,
      schedule: med.schedule,
      prescriptionRequired: Boolean(med.prescriptionRequired || rule.prescriptionRequired),
      quantity: reqItem.quantity,
      mrp,
      gstRate: med.gstRate,
      lineTotal,
    });
  }

  if (needsPrescription) {
    if (!prescriptionId) {
      throw new ApiError(400, 'Prescription upload is required for Schedule H/H1 medicines');
    }
    const rx = await Prescription.findOne({
      _id: prescriptionId,
      customerId,
      storeId,
    });
    if (!rx) {
      throw new ApiError(400, 'Valid prescription for this store and customer is required');
    }
  }

  const order = await Order.create({
    orderNumber: generateOrderNumber(store.code),
    storeId,
    customerId,
    prescriptionId: prescriptionId || null,
    status: ORDER_STATUSES.PLACED,
    isRequestOnly,
    paymentMethod: finalPaymentMethod,
    paymentStatus,
    deliveryAddress,
    items: orderItems,
    totalAmount,
    statusHistory: [
      {
        status: ORDER_STATUSES.PLACED,
        changedBy: customerId,
        note: isRequestOnly ? 'Request-only order placed' : 'Order placed',
      },
    ],
  });

  await AuditLog.create({
    actorId: customerId,
    actorRole: ROLES.CUSTOMER,
    storeId,
    action: 'ORDER_PLACED',
    targetModel: 'Order',
    targetId: order._id,
    metadata: { orderNumber: order.orderNumber, totalAmount, isRequestOnly },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return order;
};

const releaseReservedBatchesInSession = async ({ order, actorId, note, session }) => {
  for (const rb of order.reservedBatches || []) {
    const updatedBatch = await Batch.findOneAndUpdate(
      {
        _id: rb.batchId,
        reservedQuantity: { $gte: rb.quantity },
      },
      { $inc: { reservedQuantity: -rb.quantity } },
      { new: true, session }
    );

    if (updatedBatch) {
      await StockMovement.create(
        [
          {
            storeId: order.storeId,
            medicineId: rb.medicineId,
            batchId: rb.batchId,
            type: MOVEMENT_TYPES.ONLINE_RELEASE,
            quantityDelta: 0,
            balanceAfter: updatedBatch.quantity,
            referenceModel: 'Order',
            referenceId: order._id,
            actorId,
            note: `${note} (released ${rb.quantity} from ${rb.batchNo})`,
          },
        ],
        { session }
      );
    }
  }

  order.reservedBatches = [];
  order.reservationExpiresAt = null;
};

const transitionOrderStatus = async ({
  storeId,
  orderId,
  targetStatus,
  reason = '',
  actor,
  meta,
}) => {
  const session = await mongoose.startSession();
  let updatedOrder;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const order = await Order.findById(orderId).session(session);
      if (!order) {
        throw new ApiError(404, 'Order not found');
      }
      if (storeId && order.storeId.toString() !== storeId.toString()) {
        throw new ApiError(403, 'Order does not belong to this branch');
      }

      // Customer can only cancel their own order
      if (actor.role === ROLES.CUSTOMER) {
        if (order.customerId.toString() !== actor._id.toString()) {
          throw new ApiError(403, 'Access denied to this order');
        }
        if (targetStatus !== ORDER_STATUSES.CANCELLED) {
          throw new ApiError(403, 'Customers can only cancel orders');
        }
      }

      const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
      if (!allowedNext.includes(targetStatus)) {
        throw new ApiError(
          400,
          `Invalid order status transition from ${order.status} to ${targetStatus}`
        );
      }

      if (targetStatus === ORDER_STATUSES.OUT_FOR_DELIVERY) {
        throw new ApiError(
          400,
          'Use the assign-delivery endpoint to move an order to OUT_FOR_DELIVERY'
        );
      }
      if (targetStatus === ORDER_STATUSES.DELIVERED) {
        throw new ApiError(
          400,
          'Use the delivery OTP confirmation endpoint to mark an order DELIVERED'
        );
      }

      if (targetStatus === ORDER_STATUSES.APPROVED) {
        if (![ROLES.PHARMACIST, ROLES.OWNER].includes(actor.role)) {
          throw new ApiError(403, 'Only a Pharmacist or Owner can approve orders');
        }

        if (order.prescriptionId) {
          await Prescription.findByIdAndUpdate(
            order.prescriptionId,
            {
              status: PRESCRIPTION_STATUSES.VERIFIED,
              verifiedBy: actor._id,
              verifiedAt: now,
            },
            { session }
          );
        }

        const reservedBatches = [];
        for (const item of order.items) {
          const candidates = await Batch.find({
            storeId: order.storeId,
            medicineId: item.medicineId,
            expiryDate: { $gt: now },
            $expr: { $gt: [{ $subtract: ['$quantity', '$reservedQuantity'] }, 0] },
          })
            .sort({ expiryDate: 1, createdAt: 1 })
            .session(session);

          let remaining = item.quantity;
          for (const candidate of candidates) {
            if (remaining <= 0) break;
            const available = candidate.quantity - candidate.reservedQuantity;
            if (available <= 0) continue;

            const takeQty = Math.min(remaining, available);
            const updatedBatch = await Batch.findOneAndUpdate(
              {
                _id: candidate._id,
                expiryDate: { $gt: now },
                $expr: {
                  $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, takeQty],
                },
              },
              { $inc: { reservedQuantity: takeQty } },
              { new: true, session }
            );

            if (!updatedBatch) {
              throw new ApiError(409, `Concurrent reservation conflict on batch ${candidate.batchNo}`);
            }

            reservedBatches.push({
              medicineId: item.medicineId,
              batchId: updatedBatch._id,
              batchNo: updatedBatch.batchNo,
              quantity: takeQty,
              mrp: updatedBatch.mrp,
            });

            await StockMovement.create(
              [
                {
                  storeId: order.storeId,
                  medicineId: item.medicineId,
                  batchId: updatedBatch._id,
                  type: MOVEMENT_TYPES.ONLINE_RESERVE,
                  quantityDelta: 0,
                  balanceAfter: updatedBatch.quantity,
                  referenceModel: 'Order',
                  referenceId: order._id,
                  actorId: actor._id,
                  note: `Reserved ${takeQty} units for ${order.orderNumber}`,
                },
              ],
              { session }
            );

            remaining -= takeQty;
          }

          if (remaining > 0) {
            throw new ApiError(400, `Insufficient stock to reserve ${item.medicineName}`);
          }
        }

        order.reservedBatches = reservedBatches;
        order.reservationExpiresAt = new Date(now.getTime() + RESERVATION_TTL_MS);
        order.approvedBy = actor._id;
        order.approvedAt = now;
      } else if (targetStatus === ORDER_STATUSES.REJECTED) {
        if (![ROLES.PHARMACIST, ROLES.OWNER].includes(actor.role)) {
          throw new ApiError(403, 'Only a Pharmacist or Owner can reject orders');
        }
        if (!reason?.trim()) {
          throw new ApiError(400, 'Rejection reason is required');
        }
        order.rejectionReason = reason.trim();
        if (order.prescriptionId) {
          await Prescription.findByIdAndUpdate(
            order.prescriptionId,
            {
              status: PRESCRIPTION_STATUSES.REJECTED,
              verifiedBy: actor._id,
              verifiedAt: now,
              rejectionReason: reason.trim(),
            },
            { session }
          );
        }
      } else if (targetStatus === ORDER_STATUSES.CANCELLED) {
        order.cancellationReason = reason?.trim() || 'Cancelled';
        if (order.reservedBatches.length > 0) {
          await releaseReservedBatchesInSession({
            order,
            actorId: actor._id,
            note: `Order ${order.orderNumber} cancelled`,
            session,
          });
        }
      }

      order.status = targetStatus;
      order.statusHistory.push({
        status: targetStatus,
        changedBy: actor._id,
        note: reason?.trim() || '',
        at: now,
      });

      await order.save({ session });

      await AuditLog.create(
        [
          {
            actorId: actor._id,
            actorRole: actor.role,
            storeId: order.storeId,
            action: `ORDER_${targetStatus}`,
            targetModel: 'Order',
            targetId: order._id,
            metadata: { orderNumber: order.orderNumber, reason },
            ip: meta?.ip,
            userAgent: meta?.userAgent,
          },
        ],
        { session }
      );

      updatedOrder = order;
    });
  } finally {
    await session.endSession();
  }

  return updatedOrder;
};

const releaseExpiredReservations = async (actorId = null) => {
  const now = new Date();
  const expiredOrders = await Order.find({
    status: ORDER_STATUSES.APPROVED,
    reservationExpiresAt: { $lte: now },
  });

  let releasedCount = 0;
  for (const ord of expiredOrders) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const order = await Order.findOne({
          _id: ord._id,
          status: ORDER_STATUSES.APPROVED,
        }).session(session);
        if (!order) return;

        await releaseReservedBatchesInSession({
          order,
          actorId: actorId || order.customerId,
          note: `Reservation timeout for ${order.orderNumber}`,
          session,
        });

        order.status = ORDER_STATUSES.CANCELLED;
        order.cancellationReason = 'Reservation payment timeout';
        order.statusHistory.push({
          status: ORDER_STATUSES.CANCELLED,
          changedBy: actorId || order.customerId,
          note: 'Reservation timeout',
          at: new Date(),
        });
        await order.save({ session });
        releasedCount += 1;
      });
    } finally {
      await session.endSession();
    }
  }

  return { releasedCount };
};

const attachCustomerOtp = (orderDoc) => {
  const obj = orderDoc.toObject ? orderDoc.toObject() : { ...orderDoc };
  if (obj.status === ORDER_STATUSES.OUT_FOR_DELIVERY && obj.deliveryOtpCipher) {
    obj.deliveryOtp = decryptOtp(obj.deliveryOtpCipher);
  }
  delete obj.deliveryOtpCipher;
  delete obj.deliveryOtpHash;
  return obj;
};

const listCustomerOrders = async ({ customerId, page = 1, limit = 20 }) => {
  const filter = { customerId };
  const skip = (page - 1) * limit;
  const [rawItems, total] = await Promise.all([
    Order.find(filter)
      .select('+deliveryOtpCipher')
      .populate('storeId', 'name address phone timings')
      .populate('deliveryPersonId', 'name phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(filter),
  ]);

  return {
    items: rawItems.map(attachCustomerOtp),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

const listStoreOrders = async ({ storeId, status, page = 1, limit = 20 }) => {
  const filter = { storeId };
  if (status) filter.status = status;
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name phone email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Order.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

const getOrderById = async ({ orderId, actor }) => {
  const order = await Order.findById(orderId)
    .select('+deliveryOtpCipher')
    .populate('storeId', 'name address phone')
    .populate('deliveryPersonId', 'name phone');
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  if (actor.role === ROLES.CUSTOMER) {
    if (order.customerId.toString() !== actor._id.toString()) {
      throw new ApiError(403, 'Access denied to this order');
    }
    return attachCustomerOtp(order);
  } else if (actor.role !== ROLES.OWNER) {
    const allowed = (actor.assignedStores || []).some(
      (id) => id.toString() === order.storeId._id.toString()
    );
    if (!allowed) {
      throw new ApiError(403, 'Access denied: order belongs to another branch');
    }
  }

  const obj = order.toObject();
  delete obj.deliveryOtpCipher;
  delete obj.deliveryOtpHash;
  return obj;
};

module.exports = {
  placeCustomerOrder,
  transitionOrderStatus,
  releaseExpiredReservations,
  listCustomerOrders,
  listStoreOrders,
  getOrderById,
};
