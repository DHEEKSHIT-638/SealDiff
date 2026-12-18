import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Project, Rule } from '../src/models/index.js';
import { deleteRule } from '../src/services/ruleService.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/db.js';

describe('@sealdiff/api ruleService deleteRule', () => {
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

  it('deletes normal and non-expired demo rules while ignoring expired demo rules', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const project = await Project.create({
      ownerId,
      name: 'Rule Deletion Scope',
      slug: 'rule-deletion-scope',
      status: 'ready',
      keyCheck: 'a'.repeat(64),
      environments: [{ name: 'local', slug: 'local', order: 0, protected: false }]
    });
    const envId = project.environments[0]._id;

    const normalRule = await Rule.create({
      projectId: project._id,
      variableName: 'NORMAL_RULE',
      requiredIn: [envId],
      relation: 'any'
    });
    const activeDemoRule = await Rule.create({
      projectId: project._id,
      variableName: 'ACTIVE_DEMO_RULE',
      requiredIn: [envId],
      relation: 'match',
      demoExpiresAt: new Date(Date.now() + 60_000)
    });
    const expiredDemoRule = await Rule.create({
      projectId: project._id,
      variableName: 'EXPIRED_DEMO_RULE',
      requiredIn: [envId],
      relation: 'differ',
      demoExpiresAt: new Date(Date.now() - 60_000)
    });

    await deleteRule({
      ownerId: String(ownerId),
      projectId: String(project._id),
      variableName: 'NORMAL_RULE'
    });
    await deleteRule({
      ownerId: String(ownerId),
      projectId: String(project._id),
      variableName: 'ACTIVE_DEMO_RULE'
    });
    await deleteRule({
      ownerId: String(ownerId),
      projectId: String(project._id),
      variableName: 'EXPIRED_DEMO_RULE'
    });

    expect(await Rule.findById(normalRule._id)).toBeNull();
    expect(await Rule.findById(activeDemoRule._id)).toBeNull();
    expect(await Rule.findById(expiredDemoRule._id)).not.toBeNull();
  });
});
