import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

describe('@sealdiff/api Phase 0 skeleton', () => {
  const app = createApp({ nodeEnv: 'test' });

  it('returns liveness and database status on GET /health and /api/v1/health', async () => {
    const rootRes = await request(app).get('/health');
    expect(rootRes.status).toBe(200);
    expect(rootRes.body).toEqual({
      status: 'ok',
      database: 'disconnected'
    });
    expect(rootRes.headers['x-request-id']).toBeTruthy();

    const apiRes = await request(app).get('/api/v1/health');
    expect(apiRes.status).toBe(200);
    expect(apiRes.body).toEqual({
      status: 'ok',
      database: 'disconnected'
    });
  });

  it('returns the canonical 404 JSON error envelope for unknown API routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found.',
        details: [],
        requestId: res.headers['x-request-id']
      }
    });
  });

  it('rejects malformed JSON without leaking input or stack traces', async () => {
    const res = await request(app)
      .post('/api/v1/does-not-exist')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(res.body.error.stack).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('broken');
  });

  it('rejects JSON bodies over 100kb with HTTP 413', async () => {
    const oversized = { padding: 'a'.repeat(110 * 1024) };
    const res = await request(app).post('/api/v1/does-not-exist').send(oversized);
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('sets restrictive CSP headers via Helmet', async () => {
    const res = await request(app).get('/health');
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
  });

  it('validates required env config without leaking secrets on failure', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/sealdiff',
        JWT_SECRET: 'too-short'
      })
    ).toThrow(/Invalid server environment configuration|JWT_SECRET/);
  });

  it('enforces bcryptCost >= 12 in production while allowing lower cost under NODE_ENV=test', () => {
    expect(() =>
      createApp({
        nodeEnv: 'production',
        jwtSecret: 'production-test-secret-at-least-32-chars',
        bcryptCost: 4
      })
    ).toThrow(/bcryptCost must be at least 12 in production/);

    expect(() =>
      createApp({
        nodeEnv: 'production',
        jwtSecret: 'production-test-secret-at-least-32-chars',
        bcryptCost: 11
      })
    ).toThrow(/bcryptCost must be at least 12 in production/);

    expect(() =>
      createApp({
        nodeEnv: 'production',
        jwtSecret: 'production-test-secret-at-least-32-chars',
        bcryptCost: 12
      })
    ).not.toThrow();

    expect(() =>
      createApp({
        nodeEnv: 'test',
        bcryptCost: 4
      })
    ).not.toThrow();
  });
});
