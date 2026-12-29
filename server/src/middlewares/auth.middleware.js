const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models/User.model');
const { ApiError } = require('./error.middleware');

const ACCESS_COOKIE_NAME = 'access_token';

const requireAuth = async (req, _res, next) => {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (!token) {
      return next(new ApiError(401, 'Authentication required'));
    }

    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    const user = await User.findById(decoded.sub).select(
      '_id name email phone role assignedStores isActive'
    );

    if (!user || !user.isActive) {
      return next(new ApiError(401, 'User account not found or inactive'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { ACCESS_COOKIE_NAME, requireAuth };
