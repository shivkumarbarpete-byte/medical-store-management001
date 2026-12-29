const mongoose = require('mongoose');
const Store = require('../models/Store.model');
const Supplier = require('../models/Supplier.model');
const Medicine = require('../models/Medicine.model');
const Batch = require('../models/Batch.model');
const Purchase = require('../models/Purchase.model');
const { StockMovement, MOVEMENT_TYPES } = require('../models/StockMovement.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;

const createPurchase = async ({
  storeId,
  supplierId,
  invoiceNo,
  invoiceDate,
  paidAmount = 0,
  items,
  actor,
  meta,
}) => {
  const session = await mongoose.startSession();
  let createdPurchase;

  try {
    await session.withTransaction(async () => {
      const [store, supplier] = await Promise.all([
        Store.findById(storeId).session(session),
        Supplier.findById(supplierId).session(session),
      ]);

      if (!store || !store.isActive) {
        throw new ApiError(404, 'Store not found or inactive');
      }
      if (!supplier || !supplier.isActive) {
        throw new ApiError(404, 'Supplier not found or inactive');
      }

      const medicineIds = [...new Set(items.map((i) => i.medicineId))];
      const medicinesCount = await Medicine.countDocuments({
        _id: { $in: medicineIds },
        isActive: true,
      }).session(session);

      if (medicinesCount !== medicineIds.length) {
        throw new ApiError(400, 'One or more medicines not found or inactive');
      }

      const purchaseId = new mongoose.Types.ObjectId();
      const purchaseItems = [];
      let totalAmount = 0;

      for (const item of items) {
        const lineTotal = round2(item.quantity * item.purchasePrice);
        totalAmount = round2(totalAmount + lineTotal);

        let batch = await Batch.findOne({
          storeId,
          medicineId: item.medicineId,
          batchNo: item.batchNo,
        }).session(session);

        if (batch) {
          const existingExp = new Date(batch.expiryDate).toISOString().slice(0, 10);
          const incomingExp = new Date(item.expiryDate).toISOString().slice(0, 10);
          if (existingExp !== incomingExp) {
            throw new ApiError(
              400,
              `Batch ${item.batchNo} already exists with a different expiryDate (${existingExp})`
            );
          }
          batch.quantity += item.quantity;
          batch.purchasePrice = item.purchasePrice;
          batch.mrp = item.mrp;
          await batch.save({ session });
        } else {
          const [newBatch] = await Batch.create(
            [
              {
                storeId,
                medicineId: item.medicineId,
                batchNo: item.batchNo,
                mfgDate: item.mfgDate,
                expiryDate: item.expiryDate,
                mrp: item.mrp,
                purchasePrice: item.purchasePrice,
                quantity: item.quantity,
                reservedQuantity: 0,
              },
            ],
            { session }
          );
          batch = newBatch;
        }

        await StockMovement.create(
          [
            {
              storeId,
              medicineId: item.medicineId,
              batchId: batch._id,
              type: MOVEMENT_TYPES.PURCHASE,
              quantityDelta: item.quantity,
              balanceAfter: batch.quantity,
              referenceModel: 'Purchase',
              referenceId: purchaseId,
              actorId: actor._id,
              note: `Purchase invoice ${invoiceNo}`,
            },
          ],
          { session }
        );

        purchaseItems.push({
          medicineId: item.medicineId,
          batchId: batch._id,
          batchNo: item.batchNo,
          mfgDate: item.mfgDate,
          expiryDate: item.expiryDate,
          quantity: item.quantity,
          purchasePrice: item.purchasePrice,
          mrp: item.mrp,
          lineTotal,
        });
      }

      if (paidAmount > totalAmount) {
        throw new ApiError(400, 'paidAmount cannot exceed totalAmount');
      }

      const dueAmount = round2(totalAmount - paidAmount);

      const [purchase] = await Purchase.create(
        [
          {
            _id: purchaseId,
            storeId,
            supplierId,
            invoiceNo,
            invoiceDate,
            items: purchaseItems,
            totalAmount,
            paidAmount,
            dueAmount,
            createdBy: actor._id,
          },
        ],
        { session }
      );

      if (dueAmount > 0) {
        supplier.dueBalance = round2(supplier.dueBalance + dueAmount);
        await supplier.save({ session });
      }

      await AuditLog.create(
        [
          {
            actorId: actor._id,
            actorRole: actor.role,
            storeId,
            action: 'PURCHASE_CREATED',
            targetModel: 'Purchase',
            targetId: purchase._id,
            metadata: { invoiceNo, totalAmount, dueAmount, itemCount: items.length },
            ip: meta?.ip,
            userAgent: meta?.userAgent,
          },
        ],
        { session }
      );

      createdPurchase = purchase;
    });
  } finally {
    await session.endSession();
  }

  return createdPurchase;
};

const listPurchases = async ({ storeId, page = 1, limit = 20, supplierId }) => {
  const filter = { storeId };
  if (supplierId) {
    filter.supplierId = supplierId;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Purchase.find(filter)
      .populate('supplierId', 'name phone gstin')
      .populate('items.medicineId', 'name salt')
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Purchase.countDocuments(filter),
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

module.exports = {
  createPurchase,
  listPurchases,
};
