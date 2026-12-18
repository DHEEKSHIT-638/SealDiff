import { ZodError } from 'zod';

/**
 * Structured application error that maps cleanly to the canonical JSON envelope.
 */
export class AppError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} code
   * @param {string} message
   * @param {Array<Record<string, unknown>>} [details=[]]
   */
  constructor(statusCode, code, message, details = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Sends a 404 JSON envelope for unknown API routes.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Resource not found.',
      details: [],
      requestId: req.id || null
    }
  });
}

/**
 * Central Express error handler. Never emits stack traces or raw request bodies.
 * @param {unknown} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 */
export function errorHandler(err, req, res, _next) {
  const requestId = req.id || null;

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId
      }
    });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message
    }));
    const reasons = details
      .map((detail) => {
        if (!detail.path) return detail.message;
        const fieldTail = detail.path.split('.').pop() || detail.path;
        const mentionsField = detail.message.toLowerCase().includes(fieldTail.toLowerCase());
        return mentionsField && !detail.path.includes('.')
          ? detail.message
          : `${detail.path}: ${detail.message}`;
      })
      .filter(Boolean);
    const message = reasons.slice(0, 3).join(' ') || 'The request could not be accepted.';
    return res.status(400).json({
      error: {
        code: 'VALIDATION_FAILED',
        message,
        details,
        requestId
      }
    });
  }

  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds the allowed size limit.',
        details: [],
        requestId
      }
    });
  }

  if (err instanceof SyntaxError && err && typeof err === 'object' && 'status' in err && err.status === 400) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
        details: [],
        requestId
      }
    });
  }

  if (err && typeof err === 'object' && 'name' in err && err.name === 'CastError') {
    return res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: 'Invalid identifier format.',
        details: [],
        requestId
      }
    });
  }

  if (process.env.NODE_ENV !== 'test') {
    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.error(JSON.stringify({ requestId, errorName: safeName }));
  }

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      details: [],
      requestId
    }
  });
}
