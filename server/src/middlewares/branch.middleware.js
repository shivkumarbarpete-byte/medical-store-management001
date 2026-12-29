const mongoose = require('mongoose');
const { ROLES, BRANCH_SCOPED_ROLES } = require('../models/User.model');
const { ApiError } = require('./error.middleware');

const requireBranchAccess = (source = 'params', field = 'storeId') => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }

  const storeId = req[source]?.[field];
  if (!storeId || !mongoose.isValidObjectId(storeId)) {
    return next(new ApiError(400, `Valid ${field} is required`));
  }

  // Owner has access to all branches
  if (req.user.role === ROLES.OWNER) {
    req.storeId = storeId.toString();
    return next();
  }

  if (BRANCH_SCOPED_ROLES.includes(req.user.role)) {
    const assigned = (req.user.assignedStores || []).map((id) => id.toString());
    if (!assigned.includes(storeId.toString())) {
      return next(
        new ApiError(403, 'Access denied: you are not assigned to this branch')
      );
    }
    req.storeId = storeId.toString();
    return next();
  }

  return next(new ApiError(403, 'Branch access is restricted to store personnel'));
};

module.exports = { requireBranchAccess };
