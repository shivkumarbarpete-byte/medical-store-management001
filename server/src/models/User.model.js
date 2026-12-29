const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = Object.freeze({
  OWNER: 'Owner',
  PHARMACIST: 'Pharmacist',
  STAFF: 'Staff',
  DELIVERY: 'Delivery',
  CUSTOMER: 'Customer',
});

const ROLE_VALUES = Object.values(ROLES);
const BRANCH_SCOPED_ROLES = [ROLES.PHARMACIST, ROLES.STAFF, ROLES.DELIVERY];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLE_VALUES,
      required: true,
      default: ROLES.CUSTOMER,
    },
    assignedStores: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Store',
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1 });
userSchema.index({ assignedStores: 1 });
userSchema.index({ phone: 1 });

userSchema.methods.comparePassword = async function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

const User = mongoose.model('User', userSchema);

module.exports = {
  User,
  ROLES,
  ROLE_VALUES,
  BRANCH_SCOPED_ROLES,
};
