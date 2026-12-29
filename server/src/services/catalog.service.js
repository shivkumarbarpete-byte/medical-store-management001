const TaxScheduleConfig = require('../models/TaxScheduleConfig.model');
const Medicine = require('../models/Medicine.model');
const Supplier = require('../models/Supplier.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getTaxScheduleConfig = async () => {
  return TaxScheduleConfig.getOrCreateConfig();
};

const updateTaxScheduleConfig = async (updates, actor, meta) => {
  const config = await TaxScheduleConfig.getOrCreateConfig();

  if (updates.gstRates) {
    config.gstRates = [...new Set(updates.gstRates)].sort((a, b) => a - b);
  }
  if (updates.schedules) {
    config.schedules = updates.schedules;
  }

  await config.save();

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'TAX_SCHEDULE_UPDATED',
    targetModel: 'TaxScheduleConfig',
    targetId: config._id,
    metadata: { updatedFields: Object.keys(updates) },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return config;
};

const validateGstAndSchedule = async ({ gstRate, schedule, prescriptionRequired }) => {
  const config = await TaxScheduleConfig.getOrCreateConfig();

  if (gstRate !== undefined && !config.gstRates.includes(gstRate)) {
    throw new ApiError(
      400,
      `Invalid GST rate ${gstRate}%. Allowed rates: ${config.gstRates.join(', ')}`
    );
  }

  if (schedule !== undefined) {
    const rule = config.schedules.find((s) => s.code === schedule.toUpperCase());
    if (!rule) {
      throw new ApiError(
        400,
        `Invalid schedule '${schedule}'. Allowed: ${config.schedules.map((s) => s.code).join(', ')}`
      );
    }
    return {
      schedule: rule.code,
      prescriptionRequired: rule.prescriptionRequired ? true : Boolean(prescriptionRequired),
    };
  }

  return { schedule, prescriptionRequired };
};

const createMedicine = async (data, actor, meta) => {
  const validated = await validateGstAndSchedule({
    gstRate: data.gstRate,
    schedule: data.schedule,
    prescriptionRequired: data.prescriptionRequired,
  });

  const medicine = await Medicine.create({
    ...data,
    schedule: validated.schedule,
    prescriptionRequired: validated.prescriptionRequired,
  });

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'MEDICINE_CREATED',
    targetModel: 'Medicine',
    targetId: medicine._id,
    metadata: { name: medicine.name, schedule: medicine.schedule, gstRate: medicine.gstRate },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return medicine;
};

const updateMedicine = async (id, updates, actor, meta) => {
  const medicine = await Medicine.findById(id);
  if (!medicine) {
    throw new ApiError(404, 'Medicine not found');
  }

  if (updates.gstRate !== undefined || updates.schedule !== undefined) {
    const validated = await validateGstAndSchedule({
      gstRate: updates.gstRate ?? medicine.gstRate,
      schedule: updates.schedule ?? medicine.schedule,
      prescriptionRequired: updates.prescriptionRequired ?? medicine.prescriptionRequired,
    });
    updates.schedule = validated.schedule;
    updates.prescriptionRequired = validated.prescriptionRequired;
  }

  Object.assign(medicine, updates);
  await medicine.save();

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'MEDICINE_UPDATED',
    targetModel: 'Medicine',
    targetId: medicine._id,
    metadata: { updatedFields: Object.keys(updates) },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return medicine;
};

const listMedicines = async ({ page = 1, limit = 20, q, schedule }) => {
  const filter = { isActive: true };
  if (schedule) {
    filter.schedule = schedule;
  }
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { name: regex },
      { salt: regex },
      { manufacturer: regex },
      { barcode: q.trim() },
    ];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Medicine.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    Medicine.countDocuments(filter),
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

const createSupplier = async (data, actor, meta) => {
  const supplier = await Supplier.create(data);

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'SUPPLIER_CREATED',
    targetModel: 'Supplier',
    targetId: supplier._id,
    metadata: { name: supplier.name },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return supplier;
};

const updateSupplier = async (id, updates, actor, meta) => {
  const supplier = await Supplier.findById(id);
  if (!supplier) {
    throw new ApiError(404, 'Supplier not found');
  }

  Object.assign(supplier, updates);
  await supplier.save();

  await AuditLog.create({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'SUPPLIER_UPDATED',
    targetModel: 'Supplier',
    targetId: supplier._id,
    metadata: { updatedFields: Object.keys(updates) },
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  return supplier;
};

const listSuppliers = async ({ page = 1, limit = 20, q }) => {
  const filter = { isActive: true };
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: regex }, { phone: regex }, { gstin: regex }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Supplier.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    Supplier.countDocuments(filter),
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
  getTaxScheduleConfig,
  updateTaxScheduleConfig,
  createMedicine,
  updateMedicine,
  listMedicines,
  createSupplier,
  updateSupplier,
  listSuppliers,
};
