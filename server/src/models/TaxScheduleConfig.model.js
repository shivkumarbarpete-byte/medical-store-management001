const mongoose = require('mongoose');

const scheduleRuleSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    prescriptionRequired: {
      type: Boolean,
      default: false,
    },
    onlineOrderBlocked: {
      type: Boolean,
      default: false,
    },
    h1RegisterRequired: {
      type: Boolean,
      default: false,
    },
    minRetentionYears: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const taxScheduleConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'GLOBAL',
    },
    gstRates: {
      type: [Number],
      default: [0, 5, 12, 18, 28],
    },
    schedules: {
      type: [scheduleRuleSchema],
      default: [
        {
          code: 'NONE',
          label: 'OTC / Non-Scheduled',
          prescriptionRequired: false,
          onlineOrderBlocked: false,
          h1RegisterRequired: false,
          minRetentionYears: 0,
        },
        {
          code: 'H',
          label: 'Schedule H (Prescription Required)',
          prescriptionRequired: true,
          onlineOrderBlocked: false,
          h1RegisterRequired: false,
          minRetentionYears: 0,
        },
        {
          code: 'H1',
          label: 'Schedule H1 (Strict Prescription + 3-Year Register)',
          prescriptionRequired: true,
          onlineOrderBlocked: false,
          h1RegisterRequired: true,
          minRetentionYears: 3,
        },
        {
          code: 'X',
          label: 'Schedule X (Narcotic / Blocked Online)',
          prescriptionRequired: true,
          onlineOrderBlocked: true,
          h1RegisterRequired: false,
          minRetentionYears: 3,
        },
      ],
    },
  },
  { timestamps: true }
);

taxScheduleConfigSchema.statics.getOrCreateConfig = async function getOrCreateConfig() {
  let config = await this.findOne({ key: 'GLOBAL' });
  if (!config) {
    config = await this.create({ key: 'GLOBAL' });
  }
  return config;
};

const TaxScheduleConfig = mongoose.model('TaxScheduleConfig', taxScheduleConfigSchema);

module.exports = TaxScheduleConfig;
