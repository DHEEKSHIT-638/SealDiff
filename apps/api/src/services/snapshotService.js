import mongoose from 'mongoose';
import { buildEnvironmentMatrix } from '@sealdiff/core';
import { Snapshot } from '../models/Snapshot.js';
import { Rule } from '../models/Rule.js';
import { Waiver } from '../models/Waiver.js';
import { activeDemoFilter } from '../models/helpers.js';
import { assertValidObjectId } from '../validators/common.js';
import { AppError } from '../middleware/errorHandler.js';
import { getOwnedProjectDoc, serializeProject } from './projectService.js';

/**
 * Persists an immutable, safe snapshot containing only names, seals, and boolean flags.
 * Rejects uploads if key check has not been initialized yet.
 */
export async function createSnapshot({ ownerId, projectId, environmentId, payload }) {
  assertValidObjectId(environmentId, 'environmentId');
  const project = await getOwnedProjectDoc(ownerId, projectId);

  if (project.status !== 'ready') {
    throw new AppError(
      422,
      'KEY_SETUP_REQUIRED',
      'Project key verifier must be initialized before uploading snapshots.'
    );
  }

  const env = project.environments.id(environmentId);
  if (!env) {
    throw new AppError(404, 'NOT_FOUND', 'Environment not found.');
  }

  const created = await Snapshot.create({
    projectId: project._id,
    environmentId: env._id,
    entries: payload.entries,
    duplicates: payload.duplicates || [],
    source: payload.source,
    createdBy: ownerId
  });

  return {
    id: String(created._id),
    projectId: String(created.projectId),
    environmentId: String(created.environmentId),
    source: created.source,
    entryCount: created.entries.length,
    duplicateCount: created.duplicates.length,
    createdAt: created.createdAt
  };
}

/**
 * Deterministic latest-snapshot-per-environment aggregation.
 * Caller must verify parent project ownership before invoking.
 * @param {string | mongoose.Types.ObjectId} projectId
 * @returns {Promise<Map<string, any>>}
 */
export async function getLatestSnapshotsByEnvironment(projectId) {
  const objectProjectId = new mongoose.Types.ObjectId(String(projectId));
  const latestSnapshots = await Snapshot.aggregate([
    {
      $match: {
        projectId: objectProjectId,
        ...activeDemoFilter()
      }
    },
    { $sort: { environmentId: 1, createdAt: -1, _id: -1 } },
    {
      $group: {
        _id: '$environmentId',
        latest: { $first: '$$ROOT' }
      }
    },
    { $replaceRoot: { newRoot: '$latest' } },
    { $sort: { environmentId: 1 } }
  ]);

  const map = new Map();
  for (const snap of latestSnapshots) {
    map.set(String(snap.environmentId), snap);
  }
  return map;
}

/**
 * Loads normalized rule and active waiver records for deterministic matrix evaluation.
 * @param {string | mongoose.Types.ObjectId} projectId
 */
export async function loadProjectEvaluationInputs(projectId) {
  const [latestMap, ruleDocs, waiverDocs] = await Promise.all([
    getLatestSnapshotsByEnvironment(projectId),
    Rule.find({ projectId, ...activeDemoFilter() }).lean(),
    Waiver.find({ projectId, ...activeDemoFilter() }).lean()
  ]);

  const rules = ruleDocs.map((rule) => ({
    variableName: rule.variableName,
    requiredIn: (rule.requiredIn || []).map(String),
    relation: rule.relation
  }));

  const waivers = waiverDocs.map((w) => ({
    id: String(w._id),
    environmentId: String(w.environmentId),
    variableName: w.variableName,
    findingCode: w.findingCode,
    findingFingerprint: w.findingFingerprint,
    reason: w.reason,
    createdAt: w.createdAt
  }));

  return { latestMap, rules, waivers };
}

/**
 * Computes the complete environment matrix and PASS/HOLD verdicts for an owned project.
 */
export async function getProjectMatrix({ ownerId, projectId }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const { latestMap, rules, waivers } = await loadProjectEvaluationInputs(project._id);

  const serializedProject = serializeProject(project);
  const matrix = buildEnvironmentMatrix({
    environments: serializedProject.environments,
    snapshotsByEnvironmentId: latestMap,
    rules,
    waivers
  });

  return {
    project: serializedProject,
    waivers,
    ...matrix
  };
}

/**
 * Returns safe append-only snapshot history metadata (never raw values) for P1 comparison UI.
 */
export async function getSnapshotHistory({ ownerId, projectId, environmentId }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const filter = {
    projectId: project._id,
    ...activeDemoFilter()
  };

  if (environmentId) {
    assertValidObjectId(environmentId, 'environmentId');
    if (!project.environments.id(environmentId)) {
      throw new AppError(404, 'NOT_FOUND', 'Environment not found.');
    }
    filter.environmentId = new mongoose.Types.ObjectId(environmentId);
  }

  const docs = await Snapshot.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(50)
    .lean();

  const envNameById = new Map(project.environments.map((e) => [String(e._id), e.name]));

  return docs.map((doc) => ({
    id: String(doc._id),
    projectId: String(doc.projectId),
    environmentId: String(doc.environmentId),
    environmentName: envNameById.get(String(doc.environmentId)) || 'unknown',
    source: doc.source,
    entryCount: (doc.entries || []).length,
    duplicateCount: (doc.duplicates || []).length,
    entries: (doc.entries || []).map((e) => ({
      name: e.name,
      seal: e.seal,
      flags: e.flags
    })),
    duplicates: doc.duplicates || [],
    createdAt: doc.createdAt
  }));
}
