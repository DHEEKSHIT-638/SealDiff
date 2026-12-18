import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  FORBIDDEN_PAYLOAD_FIELDS,
  buildSafeSnapshotPayload,
  computeKeyCheck,
  computeSeal,
  decodeProjectKey,
  deriveFlags,
  generateProjectKey,
  parseEnv
} from '@sealdiff/core';
import { createApp } from '../src/app.js';
import { ensureAllIndexes } from '../src/models/index.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = path.resolve(__dirname, '../../../samples');

async function sealFixture(filename, keyBytes, projectId) {
  const raw = fs.readFileSync(path.join(SAMPLES_DIR, filename), 'utf8');
  const parsed = parseEnv(raw);
  const entries = await Promise.all(
    parsed.entries.map(async (entry) => ({
      name: entry.name,
      seal: await computeSeal(keyBytes, projectId, entry.name, entry.value),
      flags: deriveFlags(entry)
    }))
  );
  return buildSafeSnapshotPayload(entries, parsed.duplicates, 'browser');
}

describe('@sealdiff/api P0-A integration tests', () => {
  let mongoServer;
  const app = createApp({
    nodeEnv: 'test',
    jwtSecret: 'integration-test-jwt-secret-min-32-chars',
    appOrigin: 'http://localhost:5173',
    bcryptCost: 4, // Fast cost for test suite speed; cost 12 benchmarked separately
    authRateLimit: { skip: () => true }
  });

  beforeAll(async () => {
    mongoServer = await startTestMongo();
    await ensureAllIndexes();
  });

  afterAll(async () => {
    await stopTestMongo(mongoServer);
  });

  beforeEach(async () => {
    await clearTestMongo();
  });

  it('registers, logs in, reads /auth/me, logs out, and returns generic 401 on bad creds', async () => {
    const agent = request.agent(app);

    const regRes = await agent.post('/api/v1/auth/register').send({
      name: 'Alice Dev',
      email: 'Alice@Sealdiff.Example',
      password: 'synthetic-password-123'
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user).toMatchObject({
      name: 'Alice Dev',
      email: 'alice@sealdiff.example'
    });

    const cookieHeader = regRes.headers['set-cookie']?.[0] || '';
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');

    // Duplicate email -> 409
    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Two',
      email: 'alice@sealdiff.example',
      password: 'synthetic-password-123'
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_IN_USE');

    // Current user
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('alice@sealdiff.example');

    // Logout clears session
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);
    const afterLogoutMe = await agent.get('/api/v1/auth/me');
    expect(afterLogoutMe.status).toBe(401);

    // Wrong password vs unknown email -> identical generic 401
    const badPassRes = await agent.post('/api/v1/auth/login').send({
      email: 'alice@sealdiff.example',
      password: 'wrong-password'
    });
    const unknownEmailRes = await agent.post('/api/v1/auth/login').send({
      email: 'missing@sealdiff.example',
      password: 'wrong-password'
    });
    expect(badPassRes.status).toBe(401);
    expect(unknownEmailRes.status).toBe(401);
    expect(badPassRes.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknownEmailRes.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(badPassRes.body.error.message).toBe(unknownEmailRes.body.error.message);

    // Valid login succeeds
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'alice@sealdiff.example',
      password: 'synthetic-password-123'
    });
    expect(loginRes.status).toBe(200);

    // Validation errors surface clear actionable reasons without echoing raw values
    const invalidReg = await request(app).post('/api/v1/auth/register').send({
      name: 'book',
      email: 'boo@56',
      password: 'short'
    });
    expect(invalidReg.status).toBe(400);
    expect(invalidReg.body.error.code).toBe('VALIDATION_FAILED');
    expect(invalidReg.body.error.message).toContain(
      'Valid email address is required (e.g. name@example.com).'
    );
    expect(invalidReg.body.error.message).toContain('Password must be at least 8 characters.');
    expect(invalidReg.body.error.message).not.toContain('boo@56');
    expect(invalidReg.body.error.message).not.toContain('short');
  });

  it('enforces auth rate limiting and rejects untrusted Origin headers', async () => {
    const limitedApp = createApp({
      nodeEnv: 'test',
      jwtSecret: 'integration-test-jwt-secret-min-32-chars',
      appOrigin: 'http://localhost:5173',
      bcryptCost: 4,
      authRateLimit: { windowMs: 60_000, max: 2 }
    });

    await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'a@sealdiff.example', password: 'password123' });
    await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'a@sealdiff.example', password: 'password123' });
    const third = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'a@sealdiff.example', password: 'password123' });
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');

    const badOrigin = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil.example');
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('FORBIDDEN_ORIGIN');
  });

  it('enforces ownership isolation (404), one-time key-check, and environment management', async () => {
    const userA = request.agent(app);
    const userB = request.agent(app);

    await userA.post('/api/v1/auth/register').send({
      name: 'User A',
      email: 'usera@sealdiff.example',
      password: 'synthetic-password-123'
    });
    await userB.post('/api/v1/auth/register').send({
      name: 'User B',
      email: 'userb@sealdiff.example',
      password: 'synthetic-password-123'
    });

    // Unauthenticated access returns 401
    expect((await request(app).get('/api/v1/projects')).status).toBe(401);

    // Create project for User A
    const createRes = await userA.post('/api/v1/projects').send({ name: 'Billing Service' });
    expect(createRes.status).toBe(201);
    const project = createRes.body.project;
    expect(project.status).toBe('key_setup_pending');
    expect(project.keyCheck).toBeNull();
    expect(project.environments.map((e) => e.slug)).toEqual(['local', 'staging', 'production']);
    expect(project.environments[2].protected).toBe(true);

    // Duplicate project slug for same owner -> 409
    const dupProjRes = await userA.post('/api/v1/projects').send({ name: 'billing-service' });
    expect(dupProjRes.status).toBe(409);

    // Same name for User B is allowed
    expect((await userB.post('/api/v1/projects').send({ name: 'Billing Service' })).status).toBe(201);

    // User B gets 404 on User A's project & sub-resources
    expect((await userB.get(`/api/v1/projects/${project.id}`)).status).toBe(404);
    expect(
      (await userB.patch(`/api/v1/projects/${project.id}`).send({ name: 'Hijack' })).status
    ).toBe(404);
    expect((await userB.get(`/api/v1/projects/${project.id}/matrix`)).status).toBe(404);

    // Malformed ObjectId -> 400
    expect((await userA.get('/api/v1/projects/not-an-id')).status).toBe(400);

    // Upload before key-check init -> 422
    const localEnv = project.environments[0];
    const preInitSnap = await userA
      .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
      .send({ source: 'browser', entries: [], duplicates: [] });
    expect(preInitSnap.status).toBe(422);

    // One-time key-check setup
    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const keyCheck = await computeKeyCheck(keyBytes, project.id);

    const initRes = await userA
      .put(`/api/v1/projects/${project.id}/key-check`)
      .send({ keyCheck });
    expect(initRes.status).toBe(200);
    expect(initRes.body.project.status).toBe('ready');
    expect(initRes.body.project.keyCheck).toBe(keyCheck);

    // Second key-check init -> 409
    const secondInit = await userA
      .put(`/api/v1/projects/${project.id}/key-check`)
      .send({ keyCheck });
    expect(secondInit.status).toBe(409);
    expect(secondInit.body.error.code).toBe('KEY_ALREADY_INITIALISED');

    // Environment add/rename/delete limits & conflict checks
    const addQa = await userA
      .post(`/api/v1/projects/${project.id}/environments`)
      .send({ name: 'QA', protected: false });
    expect(addQa.status).toBe(201);
    const qaEnv = addQa.body.project.environments.find((e) => e.slug === 'qa');
    expect(qaEnv).toBeDefined();

    // Duplicate environment name -> 409
    expect(
      (
        await userA
          .post(`/api/v1/projects/${project.id}/environments`)
          .send({ name: 'qa', protected: false })
      ).status
    ).toBe(409);

    // Rename & protect
    const patchQa = await userA
      .patch(`/api/v1/projects/${project.id}/environments/${qaEnv.id}`)
      .send({ name: 'Preprod', protected: true });
    expect(patchQa.status).toBe(200);
    expect(patchQa.body.project.environments.find((e) => e.id === qaEnv.id).protected).toBe(true);

    // Delete unused environment -> 204
    const delQa = await userA.delete(
      `/api/v1/projects/${project.id}/environments/${qaEnv.id}`
    );
    expect(delQa.status).toBe(204);
  });

  it('rejects forbidden raw-value/key fields with 400 and enforces append-only snapshots + fixture matrix', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Matrix Tester',
      email: 'matrix@sealdiff.example',
      password: 'synthetic-password-123'
    });

    const projRes = await agent.post('/api/v1/projects').send({ name: 'Checkout App' });
    const project = projRes.body.project;
    const localEnv = project.environments.find((e) => e.slug === 'local');
    const stagingEnv = project.environments.find((e) => e.slug === 'staging');
    const prodEnv = project.environments.find((e) => e.slug === 'production');

    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const keyCheck = await computeKeyCheck(keyBytes, project.id);
    await agent.put(`/api/v1/projects/${project.id}/key-check`).send({ keyCheck });

    const validFlags = {
      empty: false,
      placeholder: false,
      localhost: false,
      whitespace: false,
      hashCut: false
    };

    // Every forbidden field at top level or entry level -> 400
    for (const field of FORBIDDEN_PAYLOAD_FIELDS) {
      const topBad = await agent
        .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
        .send({ source: 'browser', entries: [], duplicates: [], [field]: 'canary-leak' });
      expect(topBad.status, `Top-level forbidden field ${field} must return 400`).toBe(400);

      const entryBad = await agent
        .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
        .send({
          source: 'browser',
          entries: [{ name: 'API_URL', seal: 'a'.repeat(64), flags: validFlags, [field]: 'leak' }],
          duplicates: []
        });
      expect(entryBad.status, `Entry-level forbidden field ${field} must return 400`).toBe(400);
    }

    // MongoDB operator key & unknown property -> 400
    expect(
      (
        await agent
          .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
          .send({ source: 'browser', entries: [], duplicates: [], $where: '1==1' })
      ).status
    ).toBe(400);
    expect(
      (
        await agent
          .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
          .send({ source: 'browser', entries: [], duplicates: [], extraProp: true })
      ).status
    ).toBe(400);

    // Upload synthetic fixtures
    const localPayload = await sealFixture('local.env.example', keyBytes, project.id);
    const stagingPayload = await sealFixture('staging.env.example', keyBytes, project.id);
    const prodBadPayload = await sealFixture('production.env.example', keyBytes, project.id);

    const s1 = await agent
      .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
      .send(localPayload);
    expect(s1.status).toBe(201);

    // No update/delete snapshot route in P0 (append-only)
    expect(
      (
        await agent
          .delete(
            `/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots/${s1.body.snapshot.id}`
          )
      ).status
    ).toBe(404);

    // Deleting environment with snapshot -> 409 ENVIRONMENT_IN_USE
    expect(
      (await agent.delete(`/api/v1/projects/${project.id}/environments/${localEnv.id}`)).status
    ).toBe(409);

    await agent
      .post(`/api/v1/projects/${project.id}/environments/${stagingEnv.id}/snapshots`)
      .send(stagingPayload);
    await agent
      .post(`/api/v1/projects/${project.id}/environments/${prodEnv.id}/snapshots`)
      .send(prodBadPayload);

    // Set explicit JWT_SECRET = differ rule
    const ruleRes = await agent
      .put(`/api/v1/projects/${project.id}/rules/JWT_SECRET`)
      .send({
        requiredIn: [localEnv.id, stagingEnv.id, prodEnv.id],
        relation: 'differ'
      });
    expect(ruleRes.status).toBe(200);
    expect(ruleRes.body.rule.relation).toBe('differ');

    // Matrix -> production HOLD with exact expected findings
    const holdMatrix = await agent.get(`/api/v1/projects/${project.id}/matrix`);
    expect(holdMatrix.status).toBe(200);
    const prodSummary = holdMatrix.body.environments.find((e) => e.slug === 'production');
    expect(prodSummary.verdict).toBe('HOLD');
    expect(
      holdMatrix.body.findings
        .filter((f) => f.environmentId === prodEnv.id)
        .map((f) => `${f.variableName}:${f.code}:${f.severity}`)
    ).toEqual([
      'API_URL:LOCALHOST:BLOCK',
      'FEATURE_FLAG_AUDIT:MISSING:BLOCK',
      'JWT_SECRET:SHARED_SECRET:BLOCK',
      'WEBHOOK_TOKEN:PLACEHOLDER:BLOCK'
    ]);

    // Upload fixed production snapshot -> PASS
    const prodFixedPayload = await sealFixture('production-fixed.env.example', keyBytes, project.id);
    const fixedRes = await agent
      .post(`/api/v1/projects/${project.id}/environments/${prodEnv.id}/snapshots`)
      .send(prodFixedPayload);
    expect(fixedRes.status).toBe(201);

    const passMatrix = await agent.get(`/api/v1/projects/${project.id}/matrix`);
    expect(passMatrix.status).toBe(200);
    expect(passMatrix.body.environments.every((e) => e.verdict === 'PASS')).toBe(true);
    expect(passMatrix.body.findings).toEqual([]);

    // Remove custom rule -> 204
    const delRuleRes = await agent.delete(`/api/v1/projects/${project.id}/rules/JWT_SECRET`);
    expect(delRuleRes.status).toBe(204);
  });
});
