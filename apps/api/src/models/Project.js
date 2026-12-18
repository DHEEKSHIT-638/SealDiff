import mongoose from 'mongoose';

const embeddedEnvironmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 40
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 50
    },
    order: {
      type: Number,
      required: true,
      min: 0
    },
    protected: {
      type: Boolean,
      required: true,
      default: false
    }
  },
  { _id: true }
);

const projectSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 100
    },
    status: {
      type: String,
      enum: ['key_setup_pending', 'ready'],
      required: true,
      default: 'key_setup_pending'
    },
    keyCheck: {
      type: String,
      default: null,
      match: /^[0-9a-f]{64}$/
    },
    environments: {
      type: [embeddedEnvironmentSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 6,
        message: 'A project must have between 1 and 6 environments.'
      }
    },
    demoExpiresAt: {
      type: Date,
      required: false
    }
  },
  {
    collection: 'projects',
    timestamps: true
  }
);

projectSchema.index({ ownerId: 1, slug: 1 }, { unique: true });
projectSchema.index({ ownerId: 1, updatedAt: -1 });
projectSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const Project = mongoose.models.Project || mongoose.model('Project', projectSchema);
