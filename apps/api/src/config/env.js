import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  APP_ORIGIN: z.string().url('APP_ORIGIN must be a valid URL').default('http://localhost:5173'),
  DEMO_DATA_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30)
});

/**
 * Validates runtime environment configuration without logging secret values.
 * @param {NodeJS.ProcessEnv} [rawEnv=process.env]
 * @returns {z.infer<typeof envSchema>}
 */
export function loadEnv(rawEnv = process.env) {
  const nodeEnv = rawEnv.NODE_ENV || 'development';
  const candidate = {
    NODE_ENV: nodeEnv,
    PORT: rawEnv.PORT,
    MONGODB_URI:
      rawEnv.MONGODB_URI ||
      (nodeEnv === 'test' ? 'mongodb://127.0.0.1:27017/sealdiff_test' : undefined),
    JWT_SECRET:
      rawEnv.JWT_SECRET ||
      (nodeEnv === 'test' ? 'test-only-jwt-secret-minimum-32-chars' : undefined),
    APP_ORIGIN: rawEnv.APP_ORIGIN,
    DEMO_DATA_TTL_DAYS: rawEnv.DEMO_DATA_TTL_DAYS
  };

  const parsed = envSchema.safeParse(candidate);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'env').join(', ');
    throw new Error(`Invalid server environment configuration for: ${fields}`);
  }

  if (parsed.data.NODE_ENV === 'production' && parsed.data.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }

  return parsed.data;
}
