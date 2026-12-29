const express = require('express');
const userController = require('../controllers/user.controller');
const validate = require('../middlewares/validate.middleware');
const { requireAuth } = require('../middlewares/auth.middleware');
const { requireRole } = require('../middlewares/role.middleware');
const { ROLES } = require('../models/User.model');
const {
  createStaffSchema,
  updateStaffSchema,
  staffIdParamSchema,
  listStaffQuerySchema,
} = require('../validators/user.validator');

const router = express.Router();

// Only Owner can manage staff accounts
router.use(requireAuth, requireRole(ROLES.OWNER));

router.post(
  '/staff',
  validate({ body: createStaffSchema }),
  userController.createStaff
);

router.get(
  '/staff',
  validate({ query: listStaffQuerySchema }),
  userController.listStaff
);

router.patch(
  '/staff/:id',
  validate({ params: staffIdParamSchema, body: updateStaffSchema }),
  userController.updateStaff
);

module.exports = router;
