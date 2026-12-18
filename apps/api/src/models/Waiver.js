import mongoose from 'mongoose';

/**
 * P1 finding-specific self-lapsing waiver model (routes/UI deferred to P1).
 */
const waiverSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    environmentId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    variableName: {
      type: String,
      required: true,
      match: /^[A-Za-z_][A-Za-z0-9_]{0,127}$/
    },
    findingCode: {
      type: String,
      required: true
    },
    findingFingerprint: {
      type: String,
      required: true
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    demoExpiresAt: {
      type: Date,
      required: false
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    collection: 'waivers',
    timestamps: false
  }
);

waiverSchema.index(
  {
    projectId: 1,
    environmentId: 1,
    variableName: 1,
    findingCode: 1,
    findingFingerprint: 1
  },
  { unique: true }
);
waiverSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const Waiver = mongoose.models.Waiver || mongoose.model('Waiver', waiverSchema);
