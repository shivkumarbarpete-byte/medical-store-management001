const mongoose = require('mongoose');
const { User, ROLES } = require('../models/User.model');
const Batch = require('../models/Batch.model');
const { StockMovement, MOVEMENT_TYPES } = require('../models/StockMovement.model');
const { Order, ORDER_STATUSES } = require('../models/Order.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');
const {
  generateOtp,
  hashOtp,
  verifyOtpHash,
  encryptOtp,
} = require('../utils/otpCrypto');

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 24 * 60 * 60 * 1000;

const listBranchDeliveryPersons = async (storeId) => {
  return User.find({
    role: ROLES.DELIVERY,
    isActive: true,
    assignedStores: storeId,
  })
    .select('_id name phone email assignedStores')
    .sort({ name: 1 });
};

const assignDeliveryPerson = async ({
  storeId,
  orderId,
  deliveryPersonId,
  actor,
  meta,
}) => {
  const session = await mongoose.startSession();
  let assignedOrder;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const [order, deliveryUser] = await Promise.all([
        Order.findById(orderId).session(session),
        User.findById(deliveryPersonId).session(session),
      ]);

      if (!order) {
        throw new ApiError(404, 'Order not found');
      }
      if (order.storeId.toString() !== storeId.toString()) {
        throw new ApiError(403, 'Order does not belong to this branch');
      }
      if (order.status !== ORDER_STATUSES.PACKED) {
        throw new ApiError(
          400,
          `Only PACKED orders can be assigned for delivery (current: ${order.status})`
        );
      }

      if (!deliveryUser || !deliveryUser.isActive || deliveryUser.role !== ROLES.DELIVERY) {
        throw new ApiError(400, 'Selected user is not an active Delivery person');
      }

      const belongsToSameBranch = (deliveryUser.assignedStores || []).some(
        (id) => id.toString() === storeId.toString()
      );
      if (!belongsToSameBranch) {
        throw new ApiError(
          403,
          'Delivery person must belong to the same branch as the order'
        );
      }

      const otp = generateOtp();
      order.deliveryPersonId = deliveryUser._id;
      order.assignedAt = now;
      order.deliveryOtpHash = hashOtp(otp);
      order.deliveryOtpCipher = encryptOtp(otp);
      order.deliveryOtpAttempts = 0;
      order.deliveryOtpExpiresAt = new Date(now.getTime() + OTP_TTL_MS);
      order.status = ORDER_STATUSES.OUT_FOR_DELIVERY;
      order.statusHistory.push({
        status: ORDER_STATUSES.OUT_FOR_DELIVERY,
        changedBy: actor._id,
        note: `Assigned to ${deliveryUser.name}`,
        at: now,
      });

      await order.save({ session });

      await AuditLog.create(
        [
          {
            actorId: actor._id,
            actorRole: actor.role,
            storeId: order.storeId,
            action: 'DELIVERY_ASSIGNED',
            targetModel: 'Order',
            targetId: order._id,
            metadata: {
              orderNumber: order.orderNumber,
              deliveryPersonId: deliveryUser._id,
            },
            ip: meta?.ip,
            userAgent: meta?.userAgent,
          },
        ],
        { session }
      );

      assignedOrder = await Order.findById(order._id)
        .populate('deliveryPersonId', 'name phone')
        .session(session);
    });
  } finally {
    await session.endSession();
  }

  return assignedOrder;
};

const listMyDeliveries = async ({ deliveryPersonId, page = 1, limit = 20 }) => {
  const filter = {
    deliveryPersonId,
    status: { $in: [ORDER_STATUSES.OUT_FOR_DELIVERY, ORDER_STATUSES.DELIVERED] },
  };
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name phone')
      .populate('storeId', 'name address phone')
      .sort({ assignedAt: -1, createdAt: -1 })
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

const confirmDeliveryWithOtp = async ({
  orderId,
  deliveryPersonId,
  otp,
  codCollectedAmount,
  meta,
}) => {
  const now = new Date();
  const orderPrecheck = await Order.findById(orderId).select(
    '+deliveryOtpHash +deliveryOtpCipher'
  );

  if (!orderPrecheck) {
    throw new ApiError(404, 'Order not found');
  }
  if (
    !orderPrecheck.deliveryPersonId ||
    orderPrecheck.deliveryPersonId.toString() !== deliveryPersonId.toString()
  ) {
    throw new ApiError(403, 'Access denied: this order is not assigned to you');
  }
  if (orderPrecheck.status !== ORDER_STATUSES.OUT_FOR_DELIVERY) {
    throw new ApiError(
      400,
      `Invalid status transition from ${orderPrecheck.status} to ${ORDER_STATUSES.DELIVERED}`
    );
  }
  if (!orderPrecheck.deliveryOtpExpiresAt || orderPrecheck.deliveryOtpExpiresAt <= now) {
    throw new ApiError(400, 'Delivery OTP has expired');
  }
  if (orderPrecheck.deliveryOtpAttempts >= MAX_OTP_ATTEMPTS) {
    throw new ApiError(
      429,
      'Maximum OTP verification attempts exceeded. Contact store staff.'
    );
  }

  if (!verifyOtpHash(otp, orderPrecheck.deliveryOtpHash)) {
    const updated = await Order.findByIdAndUpdate(
      orderPrecheck._id,
      { $inc: { deliveryOtpAttempts: 1 } },
      { new: true }
    );
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - updated.deliveryOtpAttempts);
    throw new ApiError(
      400,
      `Invalid delivery OTP. ${remaining} attempt(s) remaining.`
    );
  }

  if (orderPrecheck.paymentMethod === 'COD') {
    if (
      codCollectedAmount === undefined ||
      Number(codCollectedAmount) !== orderPrecheck.totalAmount
    ) {
      throw new ApiError(
        400,
        `COD collected amount must equal ₹${orderPrecheck.totalAmount}`
      );
    }
  }

  const session = await mongoose.startSession();
  let deliveredOrder;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({
        _id: orderId,
        status: ORDER_STATUSES.OUT_FOR_DELIVERY,
        deliveryPersonId,
      }).session(session);

      if (!order) {
        throw new ApiError(409, 'Order state changed concurrently');
      }

      // Deduct reserved stock into actual dispatch inside transaction
      for (const rb of order.reservedBatches || []) {
        const updatedBatch = await Batch.findOneAndUpdate(
          {
            _id: rb.batchId,
            quantity: { $gte: rb.quantity },
            reservedQuantity: { $gte: rb.quantity },
          },
          {
            $inc: {
              quantity: -rb.quantity,
              reservedQuantity: -rb.quantity,
            },
          },
          { new: true, session }
        );

        if (!updatedBatch) {
          throw new ApiError(
            409,
            `Stock deduction conflict on batch ${rb.batchNo}`
          );
        }

        await StockMovement.create(
          [
            {
              storeId: order.storeId,
              medicineId: rb.medicineId,
              batchId: rb.batchId,
              type: MOVEMENT_TYPES.ONLINE_DISPATCH,
              quantityDelta: -rb.quantity,
              balanceAfter: updatedBatch.quantity,
              referenceModel: 'Order',
              referenceId: order._id,
              actorId: deliveryPersonId,
              note: `Delivered ${order.orderNumber} (${rb.batchNo})`,
            },
          ],
          { session }
        );
      }

      order.status = ORDER_STATUSES.DELIVERED;
      order.deliveredAt = now;
      order.deliveryOtpHash = null;
      order.deliveryOtpCipher = null;
      if (order.paymentMethod === 'COD') {
        order.codCollectedAmount = Number(codCollectedAmount);
        order.codCollectedAt = now;
        order.paymentStatus = 'PAID';
      }
      order.statusHistory.push({
        status: ORDER_STATUSES.DELIVERED,
        changedBy: deliveryPersonId,
        note:
          order.paymentMethod === 'COD'
            ? `Delivered with OTP; COD collected ₹${codCollectedAmount}`
            : 'Delivered with OTP',
        at: now,
      });

      await order.save({ session });

      await AuditLog.create(
        [
          {
            actorId: deliveryPersonId,
            actorRole: ROLES.DELIVERY,
            storeId: order.storeId,
            action: 'ORDER_DELIVERED',
            targetModel: 'Order',
            targetId: order._id,
            metadata: {
              orderNumber: order.orderNumber,
              codCollectedAmount: order.codCollectedAmount,
            },
            ip: meta?.ip,
            userAgent: meta?.userAgent,
          },
        ],
        { session }
      );

      deliveredOrder = order;
    });
  } finally {
    await session.endSession();
  }

  return deliveredOrder;
};

module.exports = {
  listBranchDeliveryPersons,
  assignDeliveryPerson,
  listMyDeliveries,
  confirmDeliveryWithOtp,
};
