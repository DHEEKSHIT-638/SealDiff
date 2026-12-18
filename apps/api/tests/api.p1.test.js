import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildSafeSnapshotPayload,
  computeKeyCheck,
  computeSeal,
  decodeProjectKey,
  deriveFlags,
  generateProjectKey
} from '@sealdiff/core';
import { createApp } from '../src/app.js';
import { Waiver, ensureAllIndexes } from '../src/models/index.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/db.js';

describe('@sealdiff/api P1 waivers and snapshot history integration tests', () => {
  let mongoServer;
  const app = createApp({
    nodeEnv: 'test',
    jwtSecret: 'p1-test-jwt-secret-minimum-32-chars',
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

  it('creates fingerprint-bound waivers, enforces auto-lapse on seal change, and returns snapshot history', async () => {
    const owner = request.agent(app);
    const other = request.agent(app);

    await owner.post('/api/v1/auth/register').send({
      name: 'P1 Owner',
      email: 'p1owner@sealdiff.example',
      password: 'synthetic-password-123'
    });
    await other.post('/api/v1/auth/register').send({
      name: 'P1 Other',
      email: 'p1other@sealdiff.example',
      password: 'synthetic-password-123'
    });

    const projRes = await owner.post('/api/v1/projects').send({ name: 'Waiver Test App' });
    const project = projRes.body.project;
    const prodEnv = project.environments.find((e) => e.slug === 'production');
    const localEnv = project.environments.find((e) => e.slug === 'local');

    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const keyCheck = await computeKeyCheck(keyBytes, project.id);
    await owner.put(`/api/v1/projects/${project.id}/key-check`).send({ keyCheck });

    // Upload local & production where production has a single LOCALHOST blocker
    const sealEntry = async (name, value) => ({
      name,
      seal: await computeSeal(keyBytes, project.id, name, value),
      flags: deriveFlags({ name, value })
    });

    await owner
      .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
      .send(
        buildSafeSnapshotPayload([await sealEntry('API_URL', 'http://localhost:4000')], [], 'browser')
      );

    await owner
      .post(`/api/v1/projects/${project.id}/environments/${prodEnv.id}/snapshots`)
      .send(
        buildSafeSnapshotPayload([await sealEntry('API_URL', 'http://localhost:4000')], [], 'browser')
      );

    // Restrict rule so only production is evaluated cleanly (staging has no file)
    await owner.put(`/api/v1/projects/${project.id}/rules/API_URL`).send({
      requiredIn: [localEnv.id, prodEnv.id],
      relation: 'any'
    });

    const holdMatrix = await owner.get(`/api/v1/projects/${project.id}/matrix`);
    expect(holdMatrix.body.environments.find((e) => e.slug === 'production').verdict).toBe('HOLD');
    const finding = holdMatrix.body.findings.find(
      (f) => f.environmentId === prodEnv.id && f.code === 'LOCALHOST'
    );
    expect(finding).toBeDefined();

    // Reject stale/fake fingerprint -> 422
    const badWaiver = await owner.post(`/api/v1/projects/${project.id}/waivers`).send({
      environmentId: prodEnv.id,
      variableName: 'API_URL',
      findingCode: 'LOCALHOST',
      findingFingerprint: 'stale-or-fabricated-fingerprint',
      reason: 'Temporary tunnel during cutover'
    });
    expect(badWaiver.status).toBe(422);

    // Create exact fingerprint-bound waiver -> 201
    const waiverRes = await owner.post(`/api/v1/projects/${project.id}/waivers`).send({
      environmentId: prodEnv.id,
      variableName: 'API_URL',
      findingCode: 'LOCALHOST',
      findingFingerprint: finding.fingerprint,
      reason: 'Temporary loopback reverse proxy during cutover'
    });
    expect(waiverRes.status).toBe(201);
    const waiver = waiverRes.body.waiver;

    // Duplicate waiver -> 409
    expect(
      (
        await owner.post(`/api/v1/projects/${project.id}/waivers`).send({
          environmentId: prodEnv.id,
          variableName: 'API_URL',
          findingCode: 'LOCALHOST',
          findingFingerprint: finding.fingerprint,
          reason: 'Duplicate attempt'
        })
      ).status
    ).toBe(409);

    // Matrix now shows finding waived and production PASS
    const passMatrix = await owner.get(`/api/v1/projects/${project.id}/matrix`);
    expect(passMatrix.body.environments.find((e) => e.slug === 'production').verdict).toBe('PASS');
    expect(passMatrix.body.findings[0].waived).toBe(true);

    // Gate check with same seal -> PASS; gate check with changed localhost URL (127.0.0.1) -> auto-lapses to HOLD!
    const tokRes = await owner
      .post(`/api/v1/projects/${project.id}/tokens`)
      .send({ name: 'p1-gate', allowedEnvironmentIds: [prodEnv.id] });
    const ciToken = tokRes.body.token;

    const sameCandidate = buildSafeSnapshotPayload(
      [await sealEntry('API_URL', 'http://localhost:4000')],
      [],
      'cli'
    );
    const gatePass = await request(app)
      .post('/api/v1/gate/check')
      .set('Authorization', `Bearer ${ciToken}`)
      .send({ environment: 'production', ...sameCandidate });
    expect(gatePass.status).toBe(200);
    expect(gatePass.body.verdict).toBe('PASS');

    const changedCandidate = buildSafeSnapshotPayload(
      [await sealEntry('API_URL', 'http://127.0.0.1:4000')],
      [],
      'cli'
    );
    const gateLapsed = await request(app)
      .post('/api/v1/gate/check')
      .set('Authorization', `Bearer ${ciToken}`)
      .send({ environment: 'production', ...changedCandidate });
    expect(gateLapsed.status).toBe(200);
    expect(gateLapsed.body.verdict).toBe('HOLD');
    expect(gateLapsed.body.findings[0].waived).toBe(false);

    // Cross-user access -> 404
    expect((await other.get(`/api/v1/projects/${project.id}/waivers`)).status).toBe(404);
    expect((await other.get(`/api/v1/projects/${project.id}/snapshots`)).status).toBe(404);

    // Snapshot history endpoint returns safe metadata & supports environmentId filter
    const histAll = await owner.get(`/api/v1/projects/${project.id}/snapshots`);
    expect(histAll.status).toBe(200);
    expect(histAll.body.snapshots).toHaveLength(2);
    expect(JSON.stringify(histAll.body)).not.toContain('localhost:4000');

    const histProd = await owner.get(
      `/api/v1/projects/${project.id}/snapshots?environmentId=${prodEnv.id}`
    );
    expect(histProd.status).toBe(200);
    expect(histProd.body.snapshots).toHaveLength(1);
    expect(histProd.body.snapshots[0].environmentId).toBe(prodEnv.id);

    // Delete waiver -> restores HOLD
    const delWaiver = await owner.delete(`/api/v1/projects/${project.id}/waivers/${waiver.id}`);
    expect(delWaiver.status).toBe(204);
    const revertedMatrix = await owner.get(`/api/v1/projects/${project.id}/matrix`);
    expect(revertedMatrix.body.environments.find((e) => e.slug === 'production').verdict).toBe(
      'HOLD'
    );
  });

  it('blocks deleting an environment referenced by active waivers or CI tokens, and maps invalid ObjectIds to 400', async () => {
    const owner = request.agent(app);
    const regRes = await owner.post('/api/v1/auth/register').send({
      name: 'Ref Guard',
      email: 'refguard@sealdiff.example',
      password: 'synthetic-password-123'
    });
    const ownerUserId = regRes.body.user.id;

    // Invalid ObjectId -> 400 INVALID_ID
    const invalidIdRes = await owner.get('/api/v1/projects/not-a-mongo-id');
    expect(invalidIdRes.status).toBe(400);
    expect(invalidIdRes.body.error.code).toBe('INVALID_ID');

    const projRes = await owner.post('/api/v1/projects').send({ name: 'Env Guard App' });
    const project = projRes.body.project;

    const addQaRes = await owner
      .post(`/api/v1/projects/${project.id}/environments`)
      .send({ name: 'qa', protected: true });
    expect(addQaRes.status).toBe(201);
    const qaEnv = addQaRes.body.project.environments.find((e) => e.slug === 'qa');

    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const keyCheck = await computeKeyCheck(keyBytes, project.id);
    await owner.put(`/api/v1/projects/${project.id}/key-check`).send({ keyCheck });

    // 1. Waiver-only reference guard -> 409 ENVIRONMENT_IN_USE until removed -> 204
    const waiverDoc = await Waiver.create({
      projectId: project.id,
      environmentId: qaEnv.id,
      variableName: 'API_URL',
      findingCode: 'LOCALHOST',
      findingFingerprint: `LOCALHOST:${qaEnv.id}:API_URL:synthetic`,
      reason: 'Isolated waiver reference guard check',
      createdBy: ownerUserId
    });
    const blockedByWaiver = await owner.delete(
      `/api/v1/projects/${project.id}/environments/${qaEnv.id}`
    );
    expect(blockedByWaiver.status).toBe(409);
    expect(blockedByWaiver.body.error.code).toBe('ENVIRONMENT_IN_USE');

    expect(
      (await owner.delete(`/api/v1/projects/${project.id}/waivers/${waiverDoc._id.toString()}`))
        .status
    ).toBe(204);

    // 2. Unrevoked CI token reference guard -> 409 ENVIRONMENT_IN_USE until revoked -> 204
    const tokRes = await owner
      .post(`/api/v1/projects/${project.id}/tokens`)
      .send({ name: 'qa-gate', allowedEnvironmentIds: [qaEnv.id] });
    expect(tokRes.status).toBe(201);

    const blockedByToken = await owner.delete(
      `/api/v1/projects/${project.id}/environments/${qaEnv.id}`
    );
    expect(blockedByToken.status).toBe(409);
    expect(blockedByToken.body.error.code).toBe('ENVIRONMENT_IN_USE');

    const revokeRes = await owner.delete(
      `/api/v1/projects/${project.id}/tokens/${tokRes.body.tokenId}`
    );
    expect(revokeRes.status).toBe(204);

    const afterRevoke = await owner.delete(
      `/api/v1/projects/${project.id}/environments/${qaEnv.id}`
    );
    expect(afterRevoke.status).toBe(204);
  });
});
