import { rateLimit } from 'express-rate-limit';

/**
 * Rate limiter for registration and login endpoints returning the canonical error envelope.
 * @param {{ windowMs?: number, max?: number, skip?: () => boolean }} [options]
 */
export function createAuthRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000,
    max: options.max ?? 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: options.skip,
    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many authentication attempts. Please try again later.',
          details: [],
          requestId: req.id || null
        }
      });
    }
  });
}
