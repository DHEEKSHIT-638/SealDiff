import { evaluateRules } from '@sealdiff/core';
import { Waiver } from '../models/Waiver.js';
import { activeDemoFilter } from '../models/helpers.js';
import { assertValidObjectId } from '../validators/common.js';
import { AppError } from '../middleware/errorHandler.js';
import { getOwnedProjectDoc, serializeProject } from './projectService.js';
import { loadProjectEvaluationInputs } from './snapshotService.js';

export function serializeWaiver(doc) {
  return {
    id: String(doc._id),
    projectId: String(doc.projectId),
    environmentId: String(doc.environmentId),
    variableName: doc.variableName,
    findingCode: doc.findingCode,
    findingFingerprint: doc.findingFingerprint,
    reason: doc.reason,
    createdBy: String(doc.createdBy),
    createdAt: doc.createdAt
  };
}

export async function listWaivers({ ownerId, projectId }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const docs = await Waiver.find({
    projectId: project._id,
    ...activeDemoFilter()
  })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  return docs.map(serializeWaiver);
}

/**
 * Creates a finding-specific waiver bound strictly to the currently computed
 * findingFingerprint. Rejects stale or non-existent finding fingerprints.
 */
export async function createWaiver({
  ownerId,
  projectId,
  environmentId,
  variableName,
  findingCode,
  findingFingerprint,
  reason
}) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const env = project.environments.id(environmentId);
  if (!env) {
    throw new AppError(404, 'NOT_FOUND', 'Environment not found.');
  }

  // Verify that the exact finding and fingerprint currently exist on latest snapshots.
  const { latestMap, rules } = await loadProjectEvaluationInputs(project._id);
  const serializedProject = serializeProject(project);
  const currentFindings = evaluateRules(rules, {
    environments: serializedProject.environments,
    snapshotsByEnvironmentId: latestMap
  });

  const matchingFinding = currentFindings.find(
    (f) =>
      f.environmentId === environmentId &&
      f.variableName === variableName &&
      f.code === findingCode &&
      f.fingerprint === findingFingerprint
  );

  if (!matchingFinding) {
    throw new AppError(
      422,
      'FINDING_STATE_MISMATCH',
      'Waiver target does not match any active finding fingerprint.'
    );
  }

  try {
    const created = await Waiver.create({
      projectId: project._id,
      environmentId,
      variableName,
      findingCode,
      findingFingerprint,
      reason: reason.trim(),
      createdBy: ownerId
    });
    return serializeWaiver(created);
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 11000) {
      throw new AppError(
        409,
        'WAIVER_EXISTS',
        'An active waiver already exists for this exact finding fingerprint.'
      );
    }
    throw err;
  }
}

export async function deleteWaiver({ ownerId, projectId, waiverId }) {
  assertValidObjectId(waiverId, 'waiverId');
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const deleted = await Waiver.findOneAndDelete({
    _id: waiverId,
    projectId: project._id,
    ...activeDemoFilter()
  });

  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Waiver not found.');
  }
}
