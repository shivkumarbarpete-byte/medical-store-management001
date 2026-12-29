const prescriptionService = require('../services/prescription.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const upload = async (req, res, next) => {
  try {
    const prescription = await prescriptionService.uploadPrescription({
      storeId: req.body.storeId,
      customerId: req.user._id,
      file: req.file,
      meta: getMeta(req),
    });
    res.status(201).json({ success: true, prescription });
  } catch (err) {
    next(err);
  }
};

const downloadFile = async (req, res, next) => {
  try {
    const { filePath, mimeType, originalName } =
      await prescriptionService.getPrescriptionFile({
        prescriptionId: req.params.id,
        actor: req.user,
        meta: getMeta(req),
      });
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${originalName.replace(/"/g, '')}"`
    );
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
};

module.exports = { upload, downloadFile };
