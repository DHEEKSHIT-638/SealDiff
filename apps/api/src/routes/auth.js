import { Router } from 'express';
import {
  clearSessionCookie,
  createRequireSession,
  setSessionCookie
} from '../middleware/auth.js';
import { createAuthRateLimiter } from '../middleware/rateLimit.js';
import { loginBodySchema, registerBodySchema } from '../validators/auth.js';
import { parseStrictBody } from '../validators/common.js';
import { loginUser, registerUser } from '../services/authService.js';

/**
 * Creates the /api/v1/auth router.
 * @param {{ jwtSecret: string, nodeEnv: string, bcryptCost?: number, authRateLimit?: { windowMs?: number, max?: number, skip?: () => boolean } }} config
 */
export function createAuthRouter(config) {
  const router = Router();
  const requireSession = createRequireSession(config.jwtSecret);
  const authLimiter = createAuthRateLimiter(config.authRateLimit);

  router.post('/register', authLimiter, async (req, res, next) => {
    try {
      const body = parseStrictBody(registerBodySchema, req.body);
      const { user, token } = await registerUser({
        ...body,
        bcryptCost: config.bcryptCost ?? 12,
        jwtSecret: config.jwtSecret
      });
      setSessionCookie(res, token, config.nodeEnv);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', authLimiter, async (req, res, next) => {
    try {
      const body = parseStrictBody(loginBodySchema, req.body);
      const { user, token } = await loginUser({
        ...body,
        jwtSecret: config.jwtSecret
      });
      setSessionCookie(res, token, config.nodeEnv);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, config.nodeEnv);
    res.status(204).end();
  });

  router.get('/me', requireSession, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  return router;
}
