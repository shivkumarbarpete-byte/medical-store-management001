const env = require('../config/env');
const authService = require('../services/auth.service');
const { ACCESS_COOKIE_NAME } = require('../middlewares/auth.middleware');

const setAuthCookie = (res, token) => {
  res.cookie(ACCESS_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  });
};

const getRequestMeta = (req) => ({
  ip: req.ip,
  userAgent: req.get('user-agent') || '',
});

const register = async (req, res, next) => {
  try {
    const { user, token } = await authService.registerCustomer({
      ...req.body,
      meta: getRequestMeta(req),
    });
    setAuthCookie(res, token);
    res.status(201).json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { user, token } = await authService.loginUser({
      ...req.body,
      meta: getRequestMeta(req),
    });
    setAuthCookie(res, token);
    res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

const logout = (_req, res) => {
  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/',
  });
  res.status(200).json({ success: true, message: 'Logged out' });
};

const me = async (req, res, next) => {
  try {
    const user = await authService.getMe(req.user._id);
    res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const result = await authService.requestPasswordReset({
      email: req.body.email,
      meta: getRequestMeta(req),
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const result = await authService.resetPassword({
      ...req.body,
      meta: getRequestMeta(req),
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  logout,
  me,
  forgotPassword,
  resetPassword,
};
