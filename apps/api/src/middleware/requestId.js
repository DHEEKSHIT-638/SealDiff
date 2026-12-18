import { randomUUID } from 'node:crypto';

/**
 * Attaches an opaque request ID and logs minimal non-sensitive request metadata.
 * Never logs headers, cookies, query strings, or request bodies.
 * @param {{ silent?: boolean }} [options]
 */
export function createRequestIdMiddleware(options = {}) {
  const silent = options.silent ?? process.env.NODE_ENV === 'test';

  return function requestIdMiddleware(req, res, next) {
    const requestId = randomUUID();
    req.id = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startTime = Date.now();
    res.on('finish', () => {
      if (silent) return;
      const safePath = (req.originalUrl || req.url || '/').split('?')[0];
      console.info(
        JSON.stringify({
          requestId,
          method: req.method,
          path: safePath,
          statusCode: res.statusCode,
          durationMs: Date.now() - startTime
        })
      );
    });

    next();
  };
}
