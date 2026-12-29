const catalogService = require('../services/catalog.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const getTaxScheduleConfig = async (_req, res, next) => {
  try {
    const config = await catalogService.getTaxScheduleConfig();
    res.status(200).json({ success: true, config });
  } catch (err) {
    next(err);
  }
};

const updateTaxScheduleConfig = async (req, res, next) => {
  try {
    const config = await catalogService.updateTaxScheduleConfig(
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(200).json({ success: true, config });
  } catch (err) {
    next(err);
  }
};

const createMedicine = async (req, res, next) => {
  try {
    const medicine = await catalogService.createMedicine(
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(201).json({ success: true, medicine });
  } catch (err) {
    next(err);
  }
};

const updateMedicine = async (req, res, next) => {
  try {
    const medicine = await catalogService.updateMedicine(
      req.params.id,
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(200).json({ success: true, medicine });
  } catch (err) {
    next(err);
  }
};

const listMedicines = async (req, res, next) => {
  try {
    const result = await catalogService.listMedicines(req.query);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const createSupplier = async (req, res, next) => {
  try {
    const supplier = await catalogService.createSupplier(
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(201).json({ success: true, supplier });
  } catch (err) {
    next(err);
  }
};

const updateSupplier = async (req, res, next) => {
  try {
    const supplier = await catalogService.updateSupplier(
      req.params.id,
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(200).json({ success: true, supplier });
  } catch (err) {
    next(err);
  }
};

const listSuppliers = async (req, res, next) => {
  try {
    const result = await catalogService.listSuppliers(req.query);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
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
