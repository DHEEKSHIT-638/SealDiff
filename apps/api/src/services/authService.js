import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { activeDemoFilter } from '../models/helpers.js';
import { AppError } from '../middleware/errorHandler.js';
import { signSessionToken } from '../middleware/auth.js';

// Precomputed with bcrypt cost 12 to match the production password hashing policy.
const DUMMY_PASSWORD_HASH = '$2b$12$MUN2jtq8Bxr/TaCqEQHpROBP.k0kFWgfp6eoR7oqL.JdBLWvM2cmu';

/**
 * Registers a new user with asynchronous bcryptjs password hashing.
 * @param {{ name: string, email: string, password: string, bcryptCost?: number, jwtSecret: string }} params
 */
export async function registerUser({ name, email, password, bcryptCost = 12, jwtSecret }) {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, bcryptCost);

  try {
    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash
    });

    const user = {
      id: String(created._id),
      name: created.name,
      email: created.email
    };

    const token = signSessionToken(user.id, jwtSecret);
    return { user, token };
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 11000) {
      throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists.');
    }
    throw err;
  }
}

/**
 * Authenticates a user and returns generic 401 on invalid credentials without
 * revealing whether the email exists.
 * @param {{ email: string, password: string, jwtSecret: string }} params
 */
export async function loginUser({ email, password, jwtSecret }) {
  const normalizedEmail = email.trim().toLowerCase();
  const userDoc = await User.findOne({
    email: normalizedEmail,
    ...activeDemoFilter()
  })
    .select('_id name email passwordHash')
    .lean();

  if (!userDoc) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const valid = await bcrypt.compare(password, userDoc.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const user = {
    id: String(userDoc._id),
    name: userDoc.name,
    email: userDoc.email
  };

  const token = signSessionToken(user.id, jwtSecret);
  return { user, token };
}
