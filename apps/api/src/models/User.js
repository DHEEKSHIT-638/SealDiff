import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254
    },
    passwordHash: {
      type: String,
      required: true
    },
    demoExpiresAt: {
      type: Date,
      required: false
    }
  },
  {
    collection: 'users',
    timestamps: true
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
