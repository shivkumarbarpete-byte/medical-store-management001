const userService = require('../services/user.service');

const getMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const createStaff = async (req, res, next) => {
  try {
    const user = await userService.createStaffUser({
      ...req.body,
      actor: req.user,
      meta: getMeta(req),
    });
    res.status(201).json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

const listStaff = async (req, res, next) => {
  try {
    const result = await userService.listStaffUsers(req.query);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const updateStaff = async (req, res, next) => {
  try {
    const user = await userService.updateStaffUser(
      req.params.id,
      req.body,
      req.user,
      getMeta(req)
    );
    res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createStaff,
  listStaff,
  updateStaff,
};
