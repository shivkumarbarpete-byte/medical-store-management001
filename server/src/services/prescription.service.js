const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Store = require('../models/Store.model');
const { ROLES } = require('../models/User.model');
const { Prescription } = require('../models/Prescription.model');
const AuditLog = require('../models/AuditLog.model');
const { PRESCRIPTION_DIR } = require('../middlewares/upload.middleware');
const { ApiError } = require('../middlewares/error.middleware');

const uploadPrescription = async ({ storeId, customerId, file, meta }) => {
  if (!storeId || !mongoose.isValidObjectId(storeId)) {
    fs.unlink(file.path, () => {});
    throw new ApiError(400, 'Valid storeId is required');
  }

  const store = await Store.findById(storeId);
  if (!store || !store.isActive) {
    fs.unlink(file.path, () => {});
    throw new ApiError(404, 'Store not found or inactive');
  }

  const prescription = await Prescription.create({
    customerId,
    storeId,
    storageKey: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  });

  await AuditLog.create({
    actorId: customerId,
    actorRole: ROLES.CUSTOMER,
    storeId,
    action: 'PRESCRIPTION_UPLOADED',
    targetModel: 'Prescription',
    targetId: prescription._id,
    metadata: { mimeType: file.mimetype, sizeBytes: file.size },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return prescription;
};

const getPrescriptionFile = async ({ prescriptionId, actor, meta }) => {
  if (!mongoose.isValidObjectId(prescriptionId)) {
    throw new ApiError(400, 'Invalid prescription ID');
  }

  const prescription = await Prescription.findById(prescriptionId);
  if (!prescription) {
    throw new ApiError(404, 'Prescription not found');
  }

  // Strict authorization: uploader Customer OR assigned-branch Pharmacist/Staff OR Owner
  let allowed = false;
  if (actor.role === ROLES.OWNER) {
    allowed = true;
  } else if (actor.role === ROLES.CUSTOMER) {
    allowed = prescription.customerId.toString() === actor._id.toString();
  } else if ([ROLES.PHARMACIST, ROLES.STAFF].includes(actor.role)) {
    allowed = (actor.assignedStores || []).some(
      (id) => id.toString() === prescription.storeId.toString()
    );
  }

  if (!allowed) {
    throw new ApiError(403, 'Access denied to this prescription');
  }

  const filePath = path.join(PRESCRIPTION_DIR, path.basename(prescription.storageKey));
  if (!fs.existsSync(filePath)) {
    throw new ApiError(404, 'Prescription file missing from private storage');
  }

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    storeId: prescription.storeId,
    action: 'PRESCRIPTION_ACCESSED',
    targetModel: 'Prescription',
    targetId: prescription._id,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return {
    filePath,
    mimeType: prescription.mimeType,
    originalName: prescription.originalName,
  };
};

module.exports = {
  uploadPrescription,
  getPrescriptionFile,
};
