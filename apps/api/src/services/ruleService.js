import { Rule } from '../models/Rule.js';
import { activeDemoFilter } from '../models/helpers.js';
import { AppError } from '../middleware/errorHandler.js';
import { getOwnedProjectDoc } from './projectService.js';

export function serializeRule(ruleDoc) {
  return {
    id: String(ruleDoc._id),
    projectId: String(ruleDoc.projectId),
    variableName: ruleDoc.variableName,
    requiredIn: (ruleDoc.requiredIn || []).map(String),
    relation: ruleDoc.relation,
    createdAt: ruleDoc.createdAt,
    updatedAt: ruleDoc.updatedAt
  };
}

export async function upsertRule({ ownerId, projectId, variableName, requiredIn, relation }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const validEnvIds = new Set(project.environments.map((env) => String(env._id)));

  for (const envId of requiredIn) {
    if (!validEnvIds.has(envId)) {
      throw new AppError(
        422,
        'INVALID_ENVIRONMENT_REFERENCE',
        'Rule references an environment that does not belong to this project.'
      );
    }
  }

  const dedupedRequiredIn = Array.from(new Set(requiredIn));

  const updated = await Rule.findOneAndUpdate(
    {
      projectId: project._id,
      variableName,
      ...activeDemoFilter()
    },
    {
      $set: {
        requiredIn: dedupedRequiredIn,
        relation
      },
      $setOnInsert: {
        projectId: project._id,
        variableName
      }
    },
    {
      upsert: true,
      returnDocument: 'after',
      runValidators: true
    }
  );

  return serializeRule(updated);
}

export async function deleteRule({ ownerId, projectId, variableName }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  await Rule.deleteOne({
    projectId: project._id,
    variableName,
    ...activeDemoFilter()
  });
}
