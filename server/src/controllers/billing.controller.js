const billingService = require('../services/billing.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const createCounterBill = async (req, res, next) => {
  try {
    const invoice = await billingService.createCounterBill({
      storeId: req.params.storeId,
      ...req.body,
      actor: req.user,
      meta: getMeta(req),
    });
    res.status(201).json({ success: true, invoice });
  } catch (err) {
    next(err);
  }
};

const listInvoices = async (req, res, next) => {
  try {
    const result = await billingService.listInvoices({
      storeId: req.params.storeId,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const getInvoice = async (req, res, next) => {
  try {
    const invoice = await billingService.getInvoiceById(
      req.params.storeId,
      req.params.invoiceId
    );
    res.status(200).json({ success: true, invoice });
  } catch (err) {
    next(err);
  }
};

const listH1Register = async (req, res, next) => {
  try {
    const result = await billingService.listH1Register({
      storeId: req.params.storeId,
      ...req.query,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createCounterBill,
  listInvoices,
  getInvoice,
  listH1Register,
};
