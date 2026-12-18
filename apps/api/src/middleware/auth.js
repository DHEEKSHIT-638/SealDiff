import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { activeDemoFilter } from '../models/helpers.js';
import { AppError } from './errorHandler.js';

export const SESSION_COOKIE_NAME = 'sealdiff_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Signs a short-lived session JWT containing only the user subject ID.
 * @param {string} userId
 * @param {string} jwtSecret
 * @returns {string}
 */
export function signSessionToken(userId, jwtSecret) {
  return jwt.sign({ sub: String(userId) }, jwtSecret, {
    expiresIn: '24h',
    algorithm: 'HS256'
  });
}

/**
 * Sets the httpOnly, SameSite=Strict session cookie.
 * @param {import('express').Response} res
 * @param {string} token
 * @param {string} nodeEnv
 */
export function setSessionCookie(res, token, nodeEnv) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: nodeEnv === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS
  });
}

/**
 * Clears the session cookie.
 * @param {import('express').Response} res
 * @param {string} nodeEnv
 */
export function clearSessionCookie(res, nodeEnv) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'strict',
    secure: nodeEnv === 'production',
    path: '/'
  });
}

/**
 * Express middleware verifying the httpOnly session cookie and loading the active user.
 * @param {string} jwtSecret
 */
export function createRequireSession(jwtSecret) {
  return async function requireSession(req, _res, next) {
    try {
      const token = req.cookies?.[SESSION_COOKIE_NAME];
      if (!token || typeof token !== 'string') {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
      }

      let payload;
      try {
        payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      } catch {
        throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired session.');
      }

      if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
        throw new AppError(401, 'UNAUTHENTICATED', 'Invalid session token.');
      }

      const user = await User.findOne({
        _id: payload.sub,
        ...activeDemoFilter()
      })
        .select('_id name email')
        .lean();

      if (!user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Session is no longer active.');
      }

      req.user = {
        id: String(user._id),
        name: user.name,
        email: user.email
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}
