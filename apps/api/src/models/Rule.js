import mongoose from 'mongoose';

const ruleSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true
    },
    variableName: {
      type: String,
      required: true,
      match: /^[A-Za-z_][A-Za-z0-9_]{0,127}$/
    },
    requiredIn: {
      type: [mongoose.Schema.Types.ObjectId],
      required: true,
      default: []
    },
    relation: {
      type: String,
      enum: ['any', 'match', 'differ'],
      required: true,
      default: 'any'
    },
    demoExpiresAt: {
      type: Date,
      required: false
    }
  },
  {
    collection: 'rules',
    timestamps: true
  }
);

ruleSchema.index({ projectId: 1, variableName: 1 }, { unique: true });
ruleSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const Rule = mongoose.models.Rule || mongoose.model('Rule', ruleSchema);
