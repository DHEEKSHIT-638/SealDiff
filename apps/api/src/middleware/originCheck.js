import { AppError } from './errorHandler.js';
import { SESSION_COOKIE_NAME } from './auth.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Validates the Origin header on state-changing cookie-authenticated requests
 * to reinforce SameSite=Strict CSRF protection.
 * @param {{ appOrigin: string, nodeEnv: string }} options
 */
export function createOriginCheckMiddleware({ appOrigin, nodeEnv }) {
  const allowedOrigins = new Set([appOrigin]);
  if (nodeEnv !== 'production') {
    allowedOrigins.add('http://localhost:5173');
    allowedOrigins.add('http://127.0.0.1:5173');
    allowedOrigins.add('http://localhost:4000');
    allowedOrigins.add('http://127.0.0.1:4000');
  }

  return function originCheck(req, _res, next) {
    if (!STATE_CHANGING_METHODS.has(req.method)) {
      return next();
    }

    // Bearer-token CI gate calls do not use cookies.
    if (req.path.startsWith('/gate') || req.path.startsWith('/api/v1/gate')) {
      return next();
    }

    const originHeader = req.headers.origin;
    if (originHeader) {
      if (!allowedOrigins.has(originHeader)) {
        return next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not permitted.'));
      }
      return next();
    }

    // In production, require Origin (or matching Referer) on cookie-authenticated mutations.
    if (nodeEnv === 'production' && req.cookies?.[SESSION_COOKIE_NAME]) {
      const referer = req.headers.referer;
      if (referer) {
        try {
          const refOrigin = new URL(referer).origin;
          if (allowedOrigins.has(refOrigin)) {
            return next();
          }
        } catch {
          // fall through to 403
        }
      }
      return next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Origin header is required.'));
    }

    return next();
  };
}
