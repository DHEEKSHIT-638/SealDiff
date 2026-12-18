import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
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
import { ApiToken, Snapshot, ensureAllIndexes } from '../src/models/index.js';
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
  return buildSafeSnapshotPayload(entries, parsed.duplicates, 'cli');
}

describe('@sealdiff/api P0-B release-gate and CI token integration tests', () => {
  let mongoServer;
  const app = createApp({
    nodeEnv: 'test',
    jwtSecret: 'p0b-test-jwt-secret-minimum-32-chars',
    appOrigin: 'http://localhost:5173',
    bcryptCost: 4,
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

  it('creates hashed one-time CI tokens, gates environments without persisting candidates, and enforces revocation', async () => {
    const owner = request.agent(app);
    const otherUser = request.agent(app);

    await owner.post('/api/v1/auth/register').send({
      name: 'Owner Dev',
      email: 'owner@sealdiff.example',
      password: 'synthetic-password-123'
    });
    await otherUser.post('/api/v1/auth/register').send({
      name: 'Other Dev',
      email: 'other@sealdiff.example',
      password: 'synthetic-password-123'
    });

    const projRes = await owner.post('/api/v1/projects').send({ name: 'Gate Project' });
    const project = projRes.body.project;
    const localEnv = project.environments.find((e) => e.slug === 'local');
    const stagingEnv = project.environments.find((e) => e.slug === 'staging');
    const prodEnv = project.environments.find((e) => e.slug === 'production');

    // Cannot create token before key-check init
    const preTokenRes = await owner
      .post(`/api/v1/projects/${project.id}/tokens`)
      .send({ name: 'ci-prod', allowedEnvironmentIds: [prodEnv.id] });
    expect(preTokenRes.status).toBe(422);

    // Initialize keyCheck and upload baseline local + staging + rule
    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const keyCheck = await computeKeyCheck(keyBytes, project.id);
    await owner.put(`/api/v1/projects/${project.id}/key-check`).send({ keyCheck });

    await owner
      .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
      .send(await sealFixture('local.env.example', keyBytes, project.id));
    await owner
      .post(`/api/v1/projects/${project.id}/environments/${stagingEnv.id}/snapshots`)
      .send(await sealFixture('staging.env.example', keyBytes, project.id));
    await owner.put(`/api/v1/projects/${project.id}/rules/JWT_SECRET`).send({
      requiredIn: [localEnv.id, stagingEnv.id, prodEnv.id],
      relation: 'differ'
    });

    // Create CI token scoped to production only
    const tokRes = await owner
      .post(`/api/v1/projects/${project.id}/tokens`)
      .send({ name: 'github-prod', allowedEnvironmentIds: [prodEnv.id] });
    expect(tokRes.status).toBe(201);
    const { tokenId, token: plaintextToken } = tokRes.body;
    expect(plaintextToken).toMatch(/^sdl_tok_/);

    // DB stores only SHA-256 hash; list omits hash and plaintext
    const stored = await ApiToken.findById(tokenId).lean();
    expect(stored.tokenHash).toBe(
      createHash('sha256').update(plaintextToken, 'utf8').digest('hex')
    );

    const listRes = await owner.get(`/api/v1/projects/${project.id}/tokens`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.tokens).toHaveLength(1);
    expect(JSON.stringify(listRes.body)).not.toContain(plaintextToken);
    expect(JSON.stringify(listRes.body)).not.toContain(stored.tokenHash);

    // Cross-user token access -> 404
    expect((await otherUser.get(`/api/v1/projects/${project.id}/tokens`)).status).toBe(404);
    expect(
      (await otherUser.delete(`/api/v1/projects/${project.id}/tokens/${tokenId}`)).status
    ).toBe(404);

    // Gate token cannot call project-management routes (401)
    const mgmtAttempt = await request(app)
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${plaintextToken}`);
    expect(mgmtAttempt.status).toBe(401);

    // GET /gate/context
    const ctxRes = await request(app)
      .get('/api/v1/gate/context')
      .set('Authorization', `Bearer ${plaintextToken}`);
    expect(ctxRes.status).toBe(200);
    expect(ctxRes.body.projectId).toBe(project.id);
    expect(ctxRes.body.keyCheck).toBe(keyCheck);
    expect(ctxRes.body.allowedEnvironments.map((e) => e.slug)).toEqual(['production']);

    const snapCountBefore = await Snapshot.countDocuments({ projectId: project.id });

    // POST /gate/check with bad production fixture -> HOLD
    const badCandidate = await sealFixture('production.env.example', keyBytes, project.id);
    const holdRes = await request(app)
      .post('/api/v1/gate/check')
      .set('Authorization', `Bearer ${plaintextToken}`)
      .send({ environment: 'production', ...badCandidate });
    expect(holdRes.status).toBe(200);
    expect(holdRes.body.verdict).toBe('HOLD');
    expect(holdRes.body.blockerCount).toBe(4);

    // POST /gate/check with fixed production fixture -> PASS
    const fixedCandidate = await sealFixture('production-fixed.env.example', keyBytes, project.id);
    const passRes = await request(app)
      .post('/api/v1/gate/check')
      .set('Authorization', `Bearer ${plaintextToken}`)
      .send({ environment: 'production', ...fixedCandidate });
    expect(passRes.status).toBe(200);
    expect(passRes.body.verdict).toBe('PASS');
    expect(passRes.body.findings).toEqual([]);

    // Candidate evaluations must NOT persist snapshots
    expect(await Snapshot.countDocuments({ projectId: project.id })).toBe(snapCountBefore);

    // Token restricted from evaluating staging -> 403
    const deniedEnvRes = await request(app)
      .post('/api/v1/gate/check')
      .set('Authorization', `Bearer ${plaintextToken}`)
      .send({ environment: 'staging', ...fixedCandidate });
    expect(deniedEnvRes.status).toBe(403);

    // Forbidden raw fields on /gate/check -> 400
    for (const field of FORBIDDEN_PAYLOAD_FIELDS) {
      const badGate = await request(app)
        .post('/api/v1/gate/check')
        .set('Authorization', `Bearer ${plaintextToken}`)
        .send({ environment: 'production', ...fixedCandidate, [field]: 'leak' });
      expect(badGate.status).toBe(400);
    }

    // Revoke token -> 401 on subsequent gate calls
    const revokeRes = await owner.delete(`/api/v1/projects/${project.id}/tokens/${tokenId}`);
    expect(revokeRes.status).toBe(204);

    expect(
      (
        await request(app)
          .get('/api/v1/gate/context')
          .set('Authorization', `Bearer ${plaintextToken}`)
      ).status
    ).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/gate/check')
          .set('Authorization', `Bearer ${plaintextToken}`)
          .send({ environment: 'production', ...fixedCandidate })
      ).status
    ).toBe(401);
  });
});
