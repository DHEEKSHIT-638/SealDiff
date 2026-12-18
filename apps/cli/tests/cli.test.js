import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildSafeSnapshotPayload,
  computeKeyCheck,
  computeSeal,
  decodeProjectKey,
  deriveFlags,
  generateProjectKey,
  parseEnv
} from '@sealdiff/core';
import { createApp } from '../../api/src/app.js';
import { Snapshot, ensureAllIndexes } from '../../api/src/models/index.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from '../../api/tests/helpers/db.js';
import { EXIT_ERROR, EXIT_HOLD, EXIT_PASS, runCli } from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = path.resolve(__dirname, '../../../samples');
const CLI_BIN = path.resolve(__dirname, '../bin/sealdiff.js');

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

describe('@sealdiff/cli release gate', () => {
  let mongoServer;
  let httpServer;
  let serverUrl;

  const observedRequests = [];
  const app = createApp({
    nodeEnv: 'test',
    jwtSecret: 'cli-e2e-test-jwt-secret-minimum-32-chars',
    appOrigin: 'http://127.0.0.1:5173',
    bcryptCost: 4,
    authRateLimit: { skip: () => true }
  });

  // Spy wrapper recording every raw HTTP request body hitting /api/v1/gate/*
  beforeAll(async () => {
    mongoServer = await startTestMongo();
    await ensureAllIndexes();

    const spyApp = (req, res) => {
      if (req.url.startsWith('/api/v1/gate')) {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          observedRequests.push({
            method: req.method,
            url: req.url,
            body: Buffer.concat(chunks).toString('utf8')
          });
        });
      }
      return app(req, res);
    };

    await new Promise((resolve) => {
      httpServer = app.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        serverUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
      // Replace request listener with spyApp
      httpServer.removeAllListeners('request');
      httpServer.on('request', spyApp);
    });
  });

  afterAll(async () => {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await stopTestMongo(mongoServer);
  });

  beforeEach(async () => {
    observedRequests.length = 0;
    await clearTestMongo();
  });

  async function setupProjectWithToken() {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'CLI Tester',
      email: 'cli@sealdiff.example',
      password: 'synthetic-password-123'
    });

    const projRes = await agent.post('/api/v1/projects').send({ name: 'CLI Gate App' });
    const project = projRes.body.project;
    const localEnv = project.environments.find((e) => e.slug === 'local');
    const stagingEnv = project.environments.find((e) => e.slug === 'staging');
    const prodEnv = project.environments.find((e) => e.slug === 'production');

    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const keyCheck = await computeKeyCheck(keyBytes, project.id);
    await agent.put(`/api/v1/projects/${project.id}/key-check`).send({ keyCheck });

    await agent
      .post(`/api/v1/projects/${project.id}/environments/${localEnv.id}/snapshots`)
      .send(await sealFixture('local.env.example', keyBytes, project.id));
    await agent
      .post(`/api/v1/projects/${project.id}/environments/${stagingEnv.id}/snapshots`)
      .send(await sealFixture('staging.env.example', keyBytes, project.id));
    await agent.put(`/api/v1/projects/${project.id}/rules/JWT_SECRET`).send({
      requiredIn: [localEnv.id, stagingEnv.id, prodEnv.id],
      relation: 'differ'
    });

    const tokRes = await agent
      .post(`/api/v1/projects/${project.id}/tokens`)
      .send({ name: 'ci-runner', allowedEnvironmentIds: [prodEnv.id] });

    return {
      projectId: project.id,
      rawKey,
      tokenId: tokRes.body.tokenId,
      ciToken: tokRes.body.token,
      agent
    };
  }

  it('prints usage on --help and refuses credential CLI flags with exit 2', async () => {
    const out = [];
    expect(await runCli(['--help'], { stdout: (l) => out.push(l) })).toBe(EXIT_PASS);
    expect(out.join('\n')).toContain('sealdiff check');

    const err = [];
    expect(
      await runCli(['check', '--env', 'production', '--file', 'x', '--key', 'sdl1_bad'], {
        stderr: (l) => err.push(l)
      })
    ).toBe(EXIT_ERROR);
    expect(err.join('\n')).toContain('SEALDIFF_TOKEN');
  });

  it('returns exit 1 for bad fixture, exit 0 for fixed fixture, and never leaks secrets or persists candidate', async () => {
    const { projectId, rawKey, ciToken } = await setupProjectWithToken();
    const badFile = path.join(SAMPLES_DIR, 'production.env.example');
    const fixedFile = path.join(SAMPLES_DIR, 'production-fixed.env.example');
    const snapCountBefore = await Snapshot.countDocuments({ projectId });

    // 1. Bad production fixture -> exit 1 (HOLD)
    const holdOut = [];
    const holdErr = [];
    const holdCode = await runCli(['check', '--env', 'production', '--file', badFile], {
      env: { SEALDIFF_URL: serverUrl, SEALDIFF_TOKEN: ciToken, SEALDIFF_KEY: rawKey },
      stdout: (l) => holdOut.push(l),
      stderr: (l) => holdErr.push(l)
    });
    expect(holdCode).toBe(EXIT_HOLD);
    expect(holdErr).toEqual([]);
    const holdText = holdOut.join('\n');
    expect(holdText).toContain('HOLD');
    expect(holdText).toContain('LOCALHOST');
    expect(holdText).not.toContain('demo-shared-jwt-secret-002');
    expect(holdText).not.toContain('changeme');
    expect(holdText).not.toContain(rawKey);
    expect(holdText).not.toContain(ciToken);

    // 2. Fixed production fixture -> exit 0 (PASS) via real spawned child process
    const proc = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [CLI_BIN, 'check', '--env', 'production', '--file', fixedFile],
        {
          env: {
            ...process.env,
            SEALDIFF_URL: serverUrl,
            SEALDIFF_TOKEN: ciToken,
            SEALDIFF_KEY: rawKey
          }
        }
      );
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d) => {
        stdout += d.toString('utf8');
      });
      child.stderr.on('data', (d) => {
        stderr += d.toString('utf8');
      });
      child.on('error', reject);
      child.on('close', (status) => resolve({ status, stdout, stderr }));
    });
    expect(proc.status).toBe(EXIT_PASS);
    expect(proc.stdout).toContain('PASS');
    expect(proc.stdout).not.toContain('demo-prod-unique-jwt-secret-999');
    expect(proc.stdout).not.toContain(rawKey);
    expect(proc.stdout).not.toContain(ciToken);

    // Verify zero raw values or keys in captured HTTP bodies and no candidate persistence
    const allHttpBodies = observedRequests.map((r) => r.body).join('\n');
    expect(allHttpBodies).not.toContain('demo-shared-jwt-secret-002');
    expect(allHttpBodies).not.toContain('demo-prod-unique-jwt-secret-999');
    expect(allHttpBodies).not.toContain('changeme');
    expect(allHttpBodies).not.toContain(rawKey);
    expect(await Snapshot.countDocuments({ projectId })).toBe(snapCountBefore);
  });

  it('exits 2 on wrong project key (without calling /gate/check), revoked token, and network failure', async () => {
    const { rawKey, ciToken, projectId, tokenId, agent } = await setupProjectWithToken();
    const fixedFile = path.join(SAMPLES_DIR, 'production-fixed.env.example');

    // 1. Wrong project key -> exit 2 and zero calls to /api/v1/gate/check
    const wrongKey = generateProjectKey();
    const wrongOut = [];
    const wrongErr = [];
    const wrongCode = await runCli(['check', '--env', 'production', '--file', fixedFile], {
      env: { SEALDIFF_URL: serverUrl, SEALDIFF_TOKEN: ciToken, SEALDIFF_KEY: wrongKey },
      stdout: (l) => wrongOut.push(l),
      stderr: (l) => wrongErr.push(l)
    });
    expect(wrongCode).toBe(EXIT_ERROR);
    expect(wrongErr.join('\n')).toContain('Wrong project key');
    expect(wrongErr.join('\n')).not.toContain(wrongKey);
    expect(observedRequests.some((r) => r.url.includes('/gate/check'))).toBe(false);

    // 2. Revoked token -> exit 2
    await agent.delete(`/api/v1/projects/${projectId}/tokens/${tokenId}`);
    const revokedErr = [];
    const revokedCode = await runCli(['check', '--env', 'production', '--file', fixedFile], {
      env: { SEALDIFF_URL: serverUrl, SEALDIFF_TOKEN: ciToken, SEALDIFF_KEY: rawKey },
      stderr: (l) => revokedErr.push(l)
    });
    expect(revokedCode).toBe(EXIT_ERROR);
    expect(revokedErr.join('\n')).toContain('INVALID_TOKEN');

    // 3. Network failure -> exit 2
    const netErr = [];
    const netCode = await runCli(['check', '--env', 'production', '--file', fixedFile], {
      env: { SEALDIFF_URL: serverUrl, SEALDIFF_TOKEN: ciToken, SEALDIFF_KEY: rawKey },
      fetchImpl: async () => {
        throw new Error('ECONNREFUSED');
      },
      stderr: (l) => netErr.push(l)
    });
    expect(netCode).toBe(EXIT_ERROR);
    expect(netErr.join('\n')).toContain('Network error');

    // 4. Rejects remote cleartext HTTP URLs before making any request
    let fetchCalled = false;
    const httpErr = [];
    const httpCode = await runCli(['check', '--env', 'production', '--file', fixedFile], {
      env: {
        SEALDIFF_URL: 'http://gate.example',
        SEALDIFF_TOKEN: ciToken,
        SEALDIFF_KEY: rawKey
      },
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error('Should not have been called');
      },
      stderr: (l) => httpErr.push(l)
    });
    expect(httpCode).toBe(EXIT_ERROR);
    expect(fetchCalled).toBe(false);

    // 5. Does not classify --help / --version passed as --file operands as successful help/version
    const missingFileHelpCode = await runCli(
      ['check', '--env', 'production', '--file', '--help'],
      {
        env: { SEALDIFF_URL: serverUrl, SEALDIFF_TOKEN: ciToken, SEALDIFF_KEY: rawKey },
        stderr: () => {}
      }
    );
    expect(missingFileHelpCode).toBe(EXIT_ERROR);

    const missingFileVerCode = await runCli(
      ['check', '--env', 'production', '--file', '--version'],
      {
        env: { SEALDIFF_URL: serverUrl, SEALDIFF_TOKEN: ciToken, SEALDIFF_KEY: rawKey },
        stderr: () => {}
      }
    );
    expect(missingFileVerCode).toBe(EXIT_ERROR);
  });
});
