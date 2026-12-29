const express = require('express');
const prescriptionController = require('../controllers/prescription.controller');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { uploadPrescriptionFile } = require('../middlewares/upload.middleware');
const { ROLES } = require('../models/User.model');

const router = express.Router();

router.post(
  '/',
  requireAuth,
  requireRole(ROLES.CUSTOMER),
  uploadPrescriptionFile,
  prescriptionController.upload
);

router.get('/:id/file', requireAuth, prescriptionController.downloadFile);

module.exports = router;
