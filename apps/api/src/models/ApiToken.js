import mongoose from 'mongoose';

/**
 * P0-B CI bearer token metadata (plaintext token is never stored).
 */
const apiTokenSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80
    },
    tokenHash: {
      type: String,
      required: true,
      match: /^[0-9a-f]{64}$/
    },
    scopes: {
      type: [String],
      required: true,
      default: ['gate:check']
    },
    allowedEnvironmentIds: {
      type: [mongoose.Schema.Types.ObjectId],
      required: true,
      default: []
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    lastUsedAt: {
      type: Date,
      default: null
    },
    revokedAt: {
      type: Date,
      default: null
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
    collection: 'apiTokens',
    timestamps: false
  }
);

apiTokenSchema.index({ tokenHash: 1 }, { unique: true });
apiTokenSchema.index({ projectId: 1, revokedAt: 1 });
apiTokenSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const ApiToken = mongoose.models.ApiToken || mongoose.model('ApiToken', apiTokenSchema);
