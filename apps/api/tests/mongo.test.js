import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ALL_MODELS,
  ApiToken,
  Project,
  Rule,
  Snapshot,
  User,
  Waiver,
  ensureAllIndexes
} from '../src/models/index.js';
import { activeDemoFilter } from '../src/models/helpers.js';
import { getLatestSnapshotsByEnvironment } from '../src/services/snapshotService.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/db.js';

describe('@sealdiff/api MongoDB schema, indexes, TTL, and aggregation', () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo(mongoServer);
  });

  beforeEach(async () => {
    await clearTestMongo();
  });

  it('registers all six expected collection names and creates unique, compound, and TTL indexes', async () => {
    const report = await ensureAllIndexes();
    const collectionNames = report.map((r) => r.collection);
    expect(collectionNames).toEqual([
      'users',
      'projects',
      'snapshots',
      'rules',
      'apiTokens',
      'waivers'
    ]);
    expect(ALL_MODELS).toHaveLength(6);

    const byCollection = new Map(report.map((r) => [r.collection, r.indexes]));

    // Every collection has single-field TTL index on demoExpiresAt with expireAfterSeconds: 0
    for (const col of collectionNames) {
      const ttlIdx = byCollection.get(col).find((i) => i.key.demoExpiresAt === 1);
      expect(ttlIdx, `Missing TTL index on ${col}`).toBeDefined();
      expect(ttlIdx.expireAfterSeconds).toBe(0);
    }

    // Specific unique & compound indexes
    expect(byCollection.get('users').find((i) => i.key.email === 1)?.unique).toBe(true);
    expect(
      byCollection.get('projects').find((i) => i.key.ownerId === 1 && i.key.slug === 1)?.unique
    ).toBe(true);
    expect(
      byCollection.get('projects').find((i) => i.key.ownerId === 1 && i.key.updatedAt === -1)
    ).toBeDefined();
    expect(
      byCollection
        .get('snapshots')
        .find(
          (i) =>
            i.key.projectId === 1 &&
            i.key.environmentId === 1 &&
            i.key.createdAt === -1 &&
            i.key._id === -1
        )
    ).toBeDefined();
    expect(
      byCollection.get('rules').find((i) => i.key.projectId === 1 && i.key.variableName === 1)
        ?.unique
    ).toBe(true);
    expect(byCollection.get('apiTokens').find((i) => i.key.tokenHash === 1)?.unique).toBe(true);
    expect(
      byCollection
        .get('apiTokens')
        .find((i) => i.key.projectId === 1 && i.key.revokedAt === 1)
    ).toBeDefined();
    expect(
      byCollection
        .get('waivers')
        .find(
          (i) =>
            i.key.projectId === 1 &&
            i.key.environmentId === 1 &&
            i.key.variableName === 1 &&
            i.key.findingCode === 1 &&
            i.key.findingFingerprint === 1
        )?.unique
    ).toBe(true);
  });

  it('omits demoExpiresAt on ordinary records and filters expired demo records at query time', async () => {
    const normalUser = await User.create({
      name: 'Regular User',
      email: 'regular@sealdiff.example',
      passwordHash: 'hash'
    });
    expect(normalUser.demoExpiresAt).toBeUndefined();

    const expiredDemoUser = await User.create({
      name: 'Expired Demo',
      email: 'expired-demo@sealdiff.example',
      passwordHash: 'hash',
      demoExpiresAt: new Date(Date.now() - 60_000)
    });
    expect(expiredDemoUser.demoExpiresAt).toBeInstanceOf(Date);

    const activeDemoUser = await User.create({
      name: 'Active Demo',
      email: 'active-demo@sealdiff.example',
      passwordHash: 'hash',
      demoExpiresAt: new Date(Date.now() + 60_000)
    });

    const visibleUsers = await User.find(activeDemoFilter()).lean();
    const emails = visibleUsers.map((u) => u.email).sort();
    expect(emails).toEqual([activeDemoUser.email, normalUser.email].sort());
  });

  it('selects only the latest snapshot per environment with deterministic _id tie-breaking', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const project = await Project.create({
      ownerId,
      name: 'Agg Test',
      slug: 'agg-test',
      status: 'ready',
      keyCheck: 'a'.repeat(64),
      environments: [
        { name: 'local', slug: 'local', order: 0, protected: false },
        { name: 'production', slug: 'production', order: 1, protected: true }
      ]
    });

    const localId = project.environments[0]._id;
    const prodId = project.environments[1]._id;
    const tiedTime = new Date('2026-12-17T12:00:00.000Z');
    const olderTime = new Date('2026-12-17T11:00:00.000Z');

    const flags = {
      empty: false,
      placeholder: false,
      localhost: false,
      whitespace: false,
      hashCut: false
    };

    // Older local snapshot
    await Snapshot.create({
      projectId: project._id,
      environmentId: localId,
      entries: [{ name: 'OLD_ONLY', seal: '1'.repeat(64), flags }],
      duplicates: [],
      source: 'browser',
      createdBy: ownerId,
      createdAt: olderTime
    });

    // Newer local snapshot (must NOT merge OLD_ONLY)
    const newerLocal = await Snapshot.create({
      projectId: project._id,
      environmentId: localId,
      entries: [{ name: 'NEW_LOCAL', seal: '2'.repeat(64), flags }],
      duplicates: [],
      source: 'browser',
      createdBy: ownerId,
      createdAt: tiedTime
    });

    // Two production snapshots with identical createdAt -> larger _id wins deterministically
    const prodFirstId = new mongoose.Types.ObjectId('676000000000000000000001');
    const prodSecondId = new mongoose.Types.ObjectId('676000000000000000000002');
    await Snapshot.create({
      _id: prodFirstId,
      projectId: project._id,
      environmentId: prodId,
      entries: [{ name: 'PROD_FIRST', seal: '3'.repeat(64), flags }],
      duplicates: [],
      source: 'browser',
      createdBy: ownerId,
      createdAt: tiedTime
    });
    await Snapshot.create({
      _id: prodSecondId,
      projectId: project._id,
      environmentId: prodId,
      entries: [{ name: 'PROD_SECOND', seal: '4'.repeat(64), flags }],
      duplicates: [],
      source: 'browser',
      createdBy: ownerId,
      createdAt: tiedTime
    });

    const latestMap = await getLatestSnapshotsByEnvironment(project._id);
    expect(latestMap.size).toBe(2);
    expect(String(latestMap.get(String(localId))._id)).toBe(String(newerLocal._id));
    expect(latestMap.get(String(localId)).entries.map((e) => e.name)).toEqual(['NEW_LOCAL']);
    expect(String(latestMap.get(String(prodId))._id)).toBe(String(prodSecondId));
    expect(latestMap.get(String(prodId)).entries.map((e) => e.name)).toEqual(['PROD_SECOND']);

    // Silence unused import lint for ApiToken / Rule / Waiver in collection verification
    expect(Rule.collection.collectionName).toBe('rules');
    expect(ApiToken.collection.collectionName).toBe('apiTokens');
    expect(Waiver.collection.collectionName).toBe('waivers');
  });
});
