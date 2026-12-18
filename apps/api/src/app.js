import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { createRequestIdMiddleware } from './middleware/requestId.js';
import { createOriginCheckMiddleware } from './middleware/originCheck.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createProjectsRouter } from './routes/projects.js';
import { createGateRouter } from './routes/gate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');

/**
 * Creates an importable Express application without binding a network port.
 * @param {{
 *   nodeEnv?: string,
 *   logRequests?: boolean,
 *   jwtSecret?: string,
 *   appOrigin?: string,
 *   bcryptCost?: number,
 *   authRateLimit?: { windowMs?: number, max?: number, skip?: () => boolean }
 * }} [options]
 */
export function createApp(options = {}) {
  const nodeEnv = options.nodeEnv || process.env.NODE_ENV || 'development';
  const jwtSecret =
    options.jwtSecret ||
    process.env.JWT_SECRET ||
    (nodeEnv === 'test' ? 'test-only-jwt-secret-minimum-32-chars' : '');
  const appOrigin = options.appOrigin || process.env.APP_ORIGIN || 'http://localhost:5173';

  if (!jwtSecret) {
    throw new Error('jwtSecret is required to initialize Express application.');
  }

  const bcryptCost = options.bcryptCost ?? 12;
  if (
    typeof bcryptCost !== 'number' ||
    !Number.isInteger(bcryptCost) ||
    bcryptCost < 4 ||
    (nodeEnv === 'production' && bcryptCost < 12)
  ) {
    throw new Error(
      nodeEnv === 'production'
        ? 'bcryptCost must be at least 12 in production.'
        : 'bcryptCost must be an integer >= 4.'
    );
  }

  const app = express();

  if (nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          connectSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"]
        }
      }
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(createRequestIdMiddleware({ silent: !(options.logRequests ?? nodeEnv !== 'test') }));

  const healthRouter = createHealthRouter();
  app.use('/health', healthRouter);
  app.use('/api/v1/health', healthRouter);

  const originCheck = createOriginCheckMiddleware({ appOrigin, nodeEnv });
  app.use('/api/v1', originCheck);

  app.use(
    '/api/v1/auth',
    createAuthRouter({
      jwtSecret,
      nodeEnv,
      bcryptCost,
      authRateLimit: options.authRateLimit
    })
  );

  app.use('/api/v1/projects', createProjectsRouter({ jwtSecret }));
  app.use('/api/v1/gate', createGateRouter());

  app.use('/api', notFoundHandler);

  if (nodeEnv === 'production' && fs.existsSync(WEB_DIST_DIR)) {
    app.use(express.static(WEB_DIST_DIR));
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(WEB_DIST_DIR, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
