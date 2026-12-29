const mongoose = require('mongoose');
const Store = require('../models/Store.model');
const { User, ROLES } = require('../models/User.model');
const TaxScheduleConfig = require('../models/TaxScheduleConfig.model');
const Medicine = require('../models/Medicine.model');
const Batch = require('../models/Batch.model');
const { StockMovement, MOVEMENT_TYPES } = require('../models/StockMovement.model');
const Invoice = require('../models/Invoice.model');
const H1Register = require('../models/H1Register.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;

const calculateMrpInclusiveGst = (lineTotal, gstRate) => {
  const taxableAmount = round2((lineTotal * 100) / (100 + gstRate));
  const gstAmount = round2(lineTotal - taxableAmount);
  const cgstAmount = round2(gstAmount / 2);
  const sgstAmount = round2(gstAmount - cgstAmount);
  return { taxableAmount, gstAmount, cgstAmount, sgstAmount };
};

const addYears = (date, years) => {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
};

const generateInvoiceNumber = (storeCode) => {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${storeCode}-${ts}-${rand}`;
};

const resolvePharmacistVerifier = async ({ actor, storeId, verifiedByPharmacistId, session }) => {
  if (actor.role === ROLES.PHARMACIST || actor.role === ROLES.OWNER) {
    return actor._id;
  }

  if (!verifiedByPharmacistId) {
    throw new ApiError(
      403,
      'Schedule H/H1/X medicines require prescription verification by a Pharmacist'
    );
  }

  const pharmacist = await User.findById(verifiedByPharmacistId).session(session);
  if (
    !pharmacist ||
    !pharmacist.isActive ||
    ![ROLES.PHARMACIST, ROLES.OWNER].includes(pharmacist.role)
  ) {
    throw new ApiError(403, 'Invalid pharmacist verifier');
  }

  if (pharmacist.role === ROLES.PHARMACIST) {
    const hasBranch = (pharmacist.assignedStores || []).some(
      (id) => id.toString() === storeId.toString()
    );
    if (!hasBranch) {
      throw new ApiError(403, 'Verifying pharmacist is not assigned to this branch');
    }
  }

  return pharmacist._id;
};

const createCounterBill = async ({
  storeId,
  customerName = 'Walk-in Customer',
  customerPhone = '',
  paymentMode = 'CASH',
  prescriptionInfo = {},
  verifiedByPharmacistId,
  items,
  actor,
  meta,
}) => {
  const session = await mongoose.startSession();
  let createdInvoice;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const [store, taxConfig] = await Promise.all([
        Store.findById(storeId).session(session),
        TaxScheduleConfig.getOrCreateConfig(),
      ]);

      if (!store || !store.isActive) {
        throw new ApiError(404, 'Store not found or inactive');
      }

      const scheduleMap = new Map(
        (taxConfig.schedules || []).map((s) => [s.code.toUpperCase(), s])
      );

      // Resolve medicines by medicineId or barcode
      const resolvedItems = [];
      let needsPrescription = false;

      for (const reqItem of items) {
        const med = reqItem.medicineId
          ? await Medicine.findOne({ _id: reqItem.medicineId, isActive: true }).session(session)
          : await Medicine.findOne({ barcode: reqItem.barcode, isActive: true }).session(session);

        if (!med) {
          throw new ApiError(
            404,
            `Medicine not found for ${reqItem.medicineId || reqItem.barcode}`
          );
        }

        const rule = scheduleMap.get(med.schedule) || {
          prescriptionRequired: med.prescriptionRequired,
          h1RegisterRequired: med.schedule === 'H1',
          minRetentionYears: med.schedule === 'H1' ? 3 : 0,
        };

        if (med.prescriptionRequired || rule.prescriptionRequired) {
          needsPrescription = true;
        }

        resolvedItems.push({ med, rule, quantity: reqItem.quantity });
      }

      let verifierId = null;
      if (needsPrescription) {
        if (
          !prescriptionInfo?.prescriberName?.trim() ||
          !prescriptionInfo?.prescriberAddress?.trim() ||
          !prescriptionInfo?.patientName?.trim()
        ) {
          throw new ApiError(
            400,
            'prescriberName, prescriberAddress, and patientName are required for Schedule H/H1/X medicines'
          );
        }
        verifierId = await resolvePharmacistVerifier({
          actor,
          storeId,
          verifiedByPharmacistId,
          session,
        });
      }

      const invoiceId = new mongoose.Types.ObjectId();
      const invoiceItems = [];
      const h1Entries = [];
      let totalTaxable = 0;
      let totalGst = 0;
      let grandTotal = 0;

      for (const { med, rule, quantity } of resolvedItems) {
        // FEFO: earliest non-expired batches with available (non-reserved) stock > 0
        const candidates = await Batch.find({
          storeId,
          medicineId: med._id,
          expiryDate: { $gt: now },
          $expr: { $gt: [{ $subtract: ['$quantity', '$reservedQuantity'] }, 0] },
        })
          .sort({ expiryDate: 1, createdAt: 1 })
          .session(session);

        let remaining = quantity;

        for (const candidate of candidates) {
          if (remaining <= 0) break;

          const available = candidate.quantity - candidate.reservedQuantity;
          if (available <= 0) continue;

          const takeQty = Math.min(remaining, available);

          // Atomic guard inside transaction: never negative, never consumes reservedQuantity, never expired
          const updatedBatch = await Batch.findOneAndUpdate(
            {
              _id: candidate._id,
              storeId,
              expiryDate: { $gt: now },
              $expr: {
                $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, takeQty],
              },
            },
            { $inc: { quantity: -takeQty } },
            { new: true, session }
          );

          if (!updatedBatch) {
            throw new ApiError(
              409,
              `Concurrent stock conflict for ${med.name} (Batch ${candidate.batchNo}). Please retry.`
            );
          }

          const lineTotal = round2(updatedBatch.mrp * takeQty);
          const { taxableAmount, gstAmount, cgstAmount, sgstAmount } =
            calculateMrpInclusiveGst(lineTotal, med.gstRate);

          totalTaxable = round2(totalTaxable + taxableAmount);
          totalGst = round2(totalGst + gstAmount);
          grandTotal = round2(grandTotal + lineTotal);

          invoiceItems.push({
            medicineId: med._id,
            medicineName: med.name,
            hsnCode: med.hsnCode,
            schedule: med.schedule,
            batchId: updatedBatch._id,
            batchNo: updatedBatch.batchNo,
            expiryDate: updatedBatch.expiryDate,
            quantity: takeQty,
            mrp: updatedBatch.mrp,
            gstRate: med.gstRate,
            taxableAmount,
            cgstAmount,
            sgstAmount,
            gstAmount,
            lineTotal,
          });

          await StockMovement.create(
            [
              {
                storeId,
                medicineId: med._id,
                batchId: updatedBatch._id,
                type: MOVEMENT_TYPES.COUNTER_SALE,
                quantityDelta: -takeQty,
                balanceAfter: updatedBatch.quantity,
                referenceModel: 'Invoice',
                referenceId: invoiceId,
                actorId: actor._id,
                note: `Counter sale (${updatedBatch.batchNo})`,
              },
            ],
            { session }
          );

          if (rule.h1RegisterRequired || med.schedule === 'H1') {
            const retentionYears = Math.max(3, rule.minRetentionYears || 3);
            h1Entries.push({
              storeId,
              invoiceId,
              medicineId: med._id,
              medicineName: med.name,
              batchNo: updatedBatch.batchNo,
              prescriberName: prescriptionInfo.prescriberName.trim(),
              prescriberAddress: prescriptionInfo.prescriberAddress.trim(),
              patientName: prescriptionInfo.patientName.trim(),
              quantity: takeQty,
              dispensedAt: now,
              retainUntil: addYears(now, retentionYears),
              verifiedBy: verifierId,
            });
          }

          remaining -= takeQty;
        }

        if (remaining > 0) {
          throw new ApiError(
            400,
            `Insufficient non-expired, unreserved stock for ${med.name} (short by ${remaining})`
          );
        }
      }

      const [invoice] = await Invoice.create(
        [
          {
            _id: invoiceId,
            storeId,
            invoiceNumber: generateInvoiceNumber(store.code),
            source: 'COUNTER',
            storeSnapshot: {
              name: store.name,
              address: `${store.address.line1}, ${store.address.city}, ${store.address.state}`,
              phone: store.phone,
              drugLicenceNo: store.drugLicenceNo,
              gstin: store.gstin,
            },
            customerName,
            customerPhone,
            prescriptionInfo: needsPrescription
              ? {
                  prescriberName: prescriptionInfo.prescriberName.trim(),
                  prescriberAddress: prescriptionInfo.prescriberAddress.trim(),
                  patientName: prescriptionInfo.patientName.trim(),
                  verifiedByPharmacistId: verifierId,
                }
              : undefined,
            items: invoiceItems,
            totalTaxable,
            totalGst,
            grandTotal,
            paymentMode,
            createdBy: actor._id,
          },
        ],
        { session }
      );

      if (h1Entries.length > 0) {
        await H1Register.insertMany(h1Entries, { session });
      }

      await AuditLog.create(
        [
          {
            actorId: actor._id,
            actorRole: actor.role,
            storeId,
            action: 'COUNTER_INVOICE_CREATED',
            targetModel: 'Invoice',
            targetId: invoice._id,
            metadata: {
              invoiceNumber: invoice.invoiceNumber,
              grandTotal,
              h1Count: h1Entries.length,
            },
            ip: meta?.ip,
            userAgent: meta?.userAgent,
          },
        ],
        { session }
      );

      createdInvoice = invoice;
    });
  } finally {
    await session.endSession();
  }

  return createdInvoice;
};

const listInvoices = async ({ storeId, page = 1, limit = 20 }) => {
  const filter = { storeId };
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Invoice.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Invoice.countDocuments(filter),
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

const getInvoiceById = async (storeId, invoiceId) => {
  const invoice = await Invoice.findOne({ _id: invoiceId, storeId });
  if (!invoice) {
    throw new ApiError(404, 'Invoice not found');
  }
  return invoice;
};

const listH1Register = async ({ storeId, page = 1, limit = 20 }) => {
  const filter = { storeId };
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    H1Register.find(filter)
      .populate('verifiedBy', 'name role')
      .sort({ dispensedAt: -1 })
      .skip(skip)
      .limit(limit),
    H1Register.countDocuments(filter),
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
  calculateMrpInclusiveGst,
  createCounterBill,
  listInvoices,
  getInvoiceById,
  listH1Register,
};
