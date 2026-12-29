const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const env = require('../config/env');
const logger = require('../config/logger');
const { User, ROLES } = require('../models/User.model');
const PasswordReset = require('../models/PasswordReset.model');
const AuditLog = require('../models/AuditLog.model');
const { ApiError } = require('../middlewares/error.middleware');

const BCRYPT_ROUNDS = 12;
const RESET_EXPIRY_MS = 15 * 60 * 1000;

const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );

const sanitizeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  assignedStores: user.assignedStores || [],
  isActive: user.isActive,
});

const hashResetToken = (rawToken) =>
  crypto.createHash('sha256').update(rawToken).digest('hex');

const registerCustomer = async ({ name, email, phone, password, meta }) => {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  // Only Customer role can self-register
  const user = await User.create({
    name,
    email,
    phone,
    passwordHash,
    role: ROLES.CUSTOMER,
    assignedStores: [],
  });

  await AuditLog.create({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_REGISTER',
    targetModel: 'User',
    targetId: user._id,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  const token = signAccessToken(user);
  return { user: sanitizeUser(user), token };
};

const loginUser = async ({ email, password, meta }) => {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  user.lastLoginAt = new Date();
  await user.save();

  await AuditLog.create({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_LOGIN',
    targetModel: 'User',
    targetId: user._id,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  const populated = await User.findById(user._id).populate(
    'assignedStores',
    'name code address timings'
  );

  const token = signAccessToken(user);
  return { user: sanitizeUser(populated), token };
};

const getMe = async (userId) => {
  const user = await User.findById(userId).populate(
    'assignedStores',
    'name code address timings'
  );
  if (!user || !user.isActive) {
    throw new ApiError(404, 'User not found');
  }
  return sanitizeUser(user);
};

const requestPasswordReset = async ({ email, meta }) => {
  const user = await User.findOne({ email, isActive: true });
  if (!user) {
    // Generic response to prevent email enumeration
    return { message: 'If that email exists, a reset link has been generated.' };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_EXPIRY_MS);

  await PasswordReset.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  await AuditLog.create({
    actorId: user._id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_REQUESTED',
    targetModel: 'User',
    targetId: user._id,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });

  // Never log reset links in production
  if (env.NODE_ENV === 'development') {
    const resetLink = `${env.CLIENT_URL}/reset-password?token=${rawToken}`;
    logger.info({ email: user.email, resetLink }, 'DEV ONLY: Password reset link');
  }

  return { message: 'If that email exists, a reset link has been generated.' };
};

const resetPassword = async ({ token, newPassword, meta }) => {
  const tokenHash = hashResetToken(token);
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const resetDoc = await PasswordReset.findOne({
        tokenHash,
        usedAt: null,
        expiresAt: { $gt: new Date() },
      }).session(session);

      if (!resetDoc) {
        throw new ApiError(400, 'Reset token is invalid or has expired');
      }

      const user = await User.findById(resetDoc.userId).session(session);
      if (!user || !user.isActive) {
        throw new ApiError(400, 'User account not found or inactive');
      }

      user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
      await user.save({ session });

      resetDoc.usedAt = new Date();
      await resetDoc.save({ session });

      await AuditLog.create(
        [
          {
            actorId: user._id,
            actorRole: user.role,
            action: 'PASSWORD_RESET_COMPLETED',
            targetModel: 'User',
            targetId: user._id,
            ip: meta?.ip,
            userAgent: meta?.userAgent,
          },
        ],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  return { message: 'Password reset successful. Please log in with your new password.' };
};

module.exports = {
  registerCustomer,
  loginUser,
  getMe,
  requestPasswordReset,
  resetPassword,
};
