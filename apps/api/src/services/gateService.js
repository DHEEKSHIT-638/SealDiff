import { buildEnvironmentMatrix } from '@sealdiff/core';
import { ApiToken } from '../models/ApiToken.js';
import { AppError } from '../middleware/errorHandler.js';
import { serializeProject } from './projectService.js';
import { loadProjectEvaluationInputs } from './snapshotService.js';

/**
 * Returns token-scoped project ID, stored keyCheck verifier, and allowed environment metadata.
 */
export function buildGateContext({ tokenDoc, project }) {
  const allowedSet = new Set((tokenDoc.allowedEnvironmentIds || []).map(String));
  const serialized = serializeProject(project);
  const allowedEnvironments = serialized.environments.filter((env) => allowedSet.has(env.id));

  return {
    projectId: serialized.id,
    projectName: serialized.name,
    keyCheck: serialized.keyCheck,
    allowedEnvironments
  };
}

/**
 * Overlays candidate entries onto latest snapshots in memory and evaluates
 * the target environment deterministically without persisting a snapshot.
 */
export async function evaluateGateCandidate({ tokenDoc, project, payload }) {
  const serialized = serializeProject(project);
  const targetQuery = payload.environment.trim().toLowerCase();

  const targetEnv = serialized.environments.find(
    (env) =>
      env.id === payload.environment.trim() ||
      env.slug === targetQuery ||
      env.name.toLowerCase() === targetQuery
  );

  if (!targetEnv) {
    throw new AppError(404, 'ENVIRONMENT_NOT_FOUND', 'Target environment not found.');
  }

  const allowedSet = new Set((tokenDoc.allowedEnvironmentIds || []).map(String));
  if (!allowedSet.has(targetEnv.id)) {
    throw new AppError(
      403,
      'TOKEN_ENVIRONMENT_DENIED',
      'CI token is not permitted to evaluate this environment.'
    );
  }

  const { latestMap, rules, waivers } = await loadProjectEvaluationInputs(project._id);

  // Overlay candidate strictly in memory (never call Snapshot.create).
  const overlayMap = new Map(latestMap);
  overlayMap.set(targetEnv.id, {
    entries: payload.entries,
    duplicates: payload.duplicates || [],
    source: payload.source,
    createdAt: new Date()
  });

  const matrix = buildEnvironmentMatrix({
    environments: serialized.environments,
    snapshotsByEnvironmentId: overlayMap,
    rules,
    waivers
  });

  const targetSummary = matrix.environments.find((e) => e.environmentId === targetEnv.id);
  const targetFindings = matrix.findings.filter((f) => f.environmentId === targetEnv.id);

  await ApiToken.updateOne({ _id: tokenDoc._id }, { $set: { lastUsedAt: new Date() } });

  return {
    projectId: serialized.id,
    environment: {
      id: targetEnv.id,
      name: targetEnv.name,
      slug: targetEnv.slug,
      protected: targetEnv.protected
    },
    verdict: targetSummary ? targetSummary.verdict : 'HOLD',
    blockerCount: targetSummary ? targetSummary.blockerCount : 0,
    warningCount: targetSummary ? targetSummary.warningCount : 0,
    infoCount: targetSummary ? targetSummary.infoCount : 0,
    findings: targetFindings
  };
}
