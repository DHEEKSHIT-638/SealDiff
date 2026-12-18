import mongoose from 'mongoose';

const snapshotFlagsSchema = new mongoose.Schema(
  {
    empty: { type: Boolean, required: true, default: false },
    placeholder: { type: Boolean, required: true, default: false },
    localhost: { type: Boolean, required: true, default: false },
    whitespace: { type: Boolean, required: true, default: false },
    hashCut: { type: Boolean, required: true, default: false }
  },
  { _id: false }
);

const snapshotEntrySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      match: /^[A-Za-z_][A-Za-z0-9_]{0,127}$/
    },
    seal: {
      type: String,
      required: true,
      match: /^[0-9a-f]{64}$/
    },
    flags: {
      type: snapshotFlagsSchema,
      required: true
    }
  },
  { _id: false }
);

const duplicateRecordSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      match: /^[A-Za-z_][A-Za-z0-9_]{0,127}$/
    },
    count: {
      type: Number,
      required: true,
      min: 2
    }
  },
  { _id: false }
);

const snapshotSchema = new mongoose.Schema(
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
    entries: {
      type: [snapshotEntrySchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 300,
        message: 'Snapshot entries cannot exceed 300.'
      }
    },
    duplicates: {
      type: [duplicateRecordSchema],
      required: true,
      default: []
    },
    source: {
      type: String,
      enum: ['browser', 'cli'],
      required: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
    collection: 'snapshots',
    timestamps: false
  }
);

snapshotSchema.index({ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 });
snapshotSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const Snapshot = mongoose.models.Snapshot || mongoose.model('Snapshot', snapshotSchema);
