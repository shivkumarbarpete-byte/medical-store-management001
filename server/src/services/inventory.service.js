const mongoose = require('mongoose');
const Batch = require('../models/Batch.model');
const Medicine = require('../models/Medicine.model');
const { StockMovement } = require('../models/StockMovement.model');

const DAY_MS = 24 * 60 * 60 * 1000;

const listBatches = async ({ storeId, page = 1, limit = 20, medicineId, includeZero = false }) => {
  const filter = { storeId };
  if (medicineId) {
    filter.medicineId = medicineId;
  }
  if (!includeZero) {
    filter.quantity = { $gt: 0 };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Batch.find(filter)
      .populate('medicineId', 'name salt manufacturer form strength schedule gstRate')
      .sort({ expiryDate: 1 })
      .skip(skip)
      .limit(limit),
    Batch.countDocuments(filter),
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

const listStockMovements = async ({ storeId, page = 1, limit = 20, medicineId, type }) => {
  const filter = { storeId };
  if (medicineId) {
    filter.medicineId = medicineId;
  }
  if (type) {
    filter.type = type;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('medicineId', 'name salt')
      .populate('batchId', 'batchNo expiryDate')
      .populate('actorId', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    StockMovement.countDocuments(filter),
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

const getStoreAlerts = async (storeId, now = new Date()) => {
  const storeObjectId = new mongoose.Types.ObjectId(storeId);
  const d30 = new Date(now.getTime() + 30 * DAY_MS);
  const d60 = new Date(now.getTime() + 60 * DAY_MS);
  const d90 = new Date(now.getTime() + 90 * DAY_MS);

  const [expiryBatches, lowStock] = await Promise.all([
    Batch.find({
      storeId: storeObjectId,
      quantity: { $gt: 0 },
      expiryDate: { $lte: d90 },
    })
      .populate('medicineId', 'name salt manufacturer')
      .sort({ expiryDate: 1 }),
    Medicine.aggregate([
      { $match: { isActive: true } },
      {
        $lookup: {
          from: 'batches',
          let: { medId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$medicineId', '$$medId'] },
                    { $eq: ['$storeId', storeObjectId] },
                    { $gt: ['$expiryDate', now] },
                  ],
                },
              },
            },
            {
              $project: {
                available: { $max: [0, { $subtract: ['$quantity', '$reservedQuantity'] }] },
              },
            },
          ],
          as: 'activeBatches',
        },
      },
      {
        $addFields: {
          availableStock: { $sum: '$activeBatches.available' },
        },
      },
      {
        $match: {
          $expr: { $lte: ['$availableStock', '$reorderLevel'] },
        },
      },
      {
        $project: {
          _id: 1,
          name: 1,
          salt: 1,
          reorderLevel: 1,
          availableStock: 1,
        },
      },
      { $sort: { availableStock: 1, name: 1 } },
    ]),
  ]);

  const expired = [];
  const expiringIn30Days = [];
  const expiringIn60Days = [];
  const expiringIn90Days = [];

  for (const batch of expiryBatches) {
    if (batch.expiryDate <= now) {
      expired.push(batch);
    } else if (batch.expiryDate <= d30) {
      expiringIn30Days.push(batch);
    } else if (batch.expiryDate <= d60) {
      expiringIn60Days.push(batch);
    } else {
      expiringIn90Days.push(batch);
    }
  }

  return {
    expired,
    expiringIn30Days,
    expiringIn60Days,
    expiringIn90Days,
    lowStock,
  };
};

module.exports = {
  listBatches,
  listStockMovements,
  getStoreAlerts,
};
