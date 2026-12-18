import { MAX_ENVIRONMENTS } from '@sealdiff/core';
import { Project } from '../models/Project.js';
import { Snapshot } from '../models/Snapshot.js';
import { Rule } from '../models/Rule.js';
import { ApiToken } from '../models/ApiToken.js';
import { Waiver } from '../models/Waiver.js';
import { activeDemoFilter, slugifyName } from '../models/helpers.js';
import { assertValidObjectId } from '../validators/common.js';
import { AppError } from '../middleware/errorHandler.js';

export function serializeProject(projectDoc) {
  return {
    id: String(projectDoc._id),
    name: projectDoc.name,
    slug: projectDoc.slug,
    status: projectDoc.status,
    keyCheck: projectDoc.keyCheck || null,
    environments: [...(projectDoc.environments || [])]
      .sort((a, b) => a.order - b.order)
      .map((env) => ({
        id: String(env._id),
        name: env.name,
        slug: env.slug,
        order: env.order,
        protected: Boolean(env.protected)
      })),
    createdAt: projectDoc.createdAt,
    updatedAt: projectDoc.updatedAt
  };
}

/**
 * Loads an owned active project or throws 404 (never confirming another user's resource exists).
 * @param {string} ownerId
 * @param {string} projectId
 */
export async function getOwnedProjectDoc(ownerId, projectId) {
  assertValidObjectId(projectId, 'projectId');
  const project = await Project.findOne({
    _id: projectId,
    ownerId,
    ...activeDemoFilter()
  });
  if (!project) {
    throw new AppError(404, 'NOT_FOUND', 'Project not found.');
  }
  return project;
}

export async function listProjects(ownerId) {
  const docs = await Project.find({
    ownerId,
    ...activeDemoFilter()
  })
    .sort({ updatedAt: -1, _id: -1 })
    .lean();

  return docs.map(serializeProject);
}

export async function createProject({ ownerId, name }) {
  const slug = slugifyName(name);
  try {
    const created = await Project.create({
      ownerId,
      name: name.trim(),
      slug,
      status: 'key_setup_pending',
      keyCheck: null,
      environments: [
        { name: 'local', slug: 'local', order: 0, protected: false },
        { name: 'staging', slug: 'staging', order: 1, protected: false },
        { name: 'production', slug: 'production', order: 2, protected: true }
      ]
    });
    return serializeProject(created);
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 11000) {
      throw new AppError(409, 'PROJECT_EXISTS', 'A project with this name already exists.');
    }
    throw err;
  }
}

export async function getProject({ ownerId, projectId }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  return serializeProject(project);
}

export async function renameProject({ ownerId, projectId, name }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  project.name = name.trim();
  project.slug = slugifyName(name);
  try {
    await project.save();
    return serializeProject(project);
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 11000) {
      throw new AppError(409, 'PROJECT_EXISTS', 'A project with this name already exists.');
    }
    throw err;
  }
}

/**
 * One-time atomic initialization of the project keyCheck verifier.
 * Rejects any second attempt with 409 KEY_ALREADY_INITIALISED.
 */
export async function initializeKeyCheck({ ownerId, projectId, keyCheck }) {
  assertValidObjectId(projectId, 'projectId');

  const updated = await Project.findOneAndUpdate(
    {
      _id: projectId,
      ownerId,
      status: 'key_setup_pending',
      keyCheck: null,
      ...activeDemoFilter()
    },
    {
      $set: {
        keyCheck,
        status: 'ready'
      }
    },
    { returnDocument: 'after' }
  );

  if (updated) {
    return serializeProject(updated);
  }

  // Verify whether project does not exist (404) or was already initialized (409).
  await getOwnedProjectDoc(ownerId, projectId);
  throw new AppError(409, 'KEY_ALREADY_INITIALISED', 'Project key verifier is already initialized.');
}

export async function addEnvironment({ ownerId, projectId, name, isProtected }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  if (project.environments.length >= MAX_ENVIRONMENTS) {
    throw new AppError(
      422,
      'ENVIRONMENT_LIMIT_REACHED',
      `A project may have at most ${MAX_ENVIRONMENTS} environments.`
    );
  }

  const slug = slugifyName(name);
  const conflict = project.environments.some(
    (env) => env.slug === slug || env.name.toLowerCase() === name.trim().toLowerCase()
  );
  if (conflict) {
    throw new AppError(409, 'ENVIRONMENT_EXISTS', 'An environment with this name already exists.');
  }

  const maxOrder = project.environments.reduce((max, env) => Math.max(max, env.order), -1);
  project.environments.push({
    name: name.trim(),
    slug,
    order: maxOrder + 1,
    protected: Boolean(isProtected)
  });

  await project.save();
  return serializeProject(project);
}

export async function updateEnvironment({ ownerId, projectId, environmentId, updates }) {
  assertValidObjectId(environmentId, 'environmentId');
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const target = project.environments.id(environmentId);
  if (!target) {
    throw new AppError(404, 'NOT_FOUND', 'Environment not found.');
  }

  if (updates.name !== undefined) {
    const nextSlug = slugifyName(updates.name);
    const conflict = project.environments.some(
      (env) =>
        String(env._id) !== environmentId &&
        (env.slug === nextSlug || env.name.toLowerCase() === updates.name.trim().toLowerCase())
    );
    if (conflict) {
      throw new AppError(409, 'ENVIRONMENT_EXISTS', 'An environment with this name already exists.');
    }
    target.name = updates.name.trim();
    target.slug = nextSlug;
  }

  if (updates.order !== undefined) {
    target.order = updates.order;
  }
  if (updates.protected !== undefined) {
    target.protected = updates.protected;
  }

  await project.save();
  return serializeProject(project);
}

export async function deleteEnvironment({ ownerId, projectId, environmentId }) {
  assertValidObjectId(environmentId, 'environmentId');
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const target = project.environments.id(environmentId);
  if (!target) {
    throw new AppError(404, 'NOT_FOUND', 'Environment not found.');
  }

  if (project.environments.length <= 1) {
    throw new AppError(409, 'LAST_ENVIRONMENT', 'Cannot remove the final environment from a project.');
  }

  const [hasSnapshot, hasRuleRef, hasWaiverRef, hasTokenRef] = await Promise.all([
    Snapshot.exists({ projectId: project._id, environmentId }),
    Rule.exists({ projectId: project._id, requiredIn: environmentId }),
    Waiver.exists({ projectId: project._id, environmentId }),
    ApiToken.exists({
      projectId: project._id,
      allowedEnvironmentIds: environmentId,
      revokedAt: null
    })
  ]);

  if (hasSnapshot || hasRuleRef || hasWaiverRef || hasTokenRef) {
    throw new AppError(
      409,
      'ENVIRONMENT_IN_USE',
      'Environment has existing snapshots, rules, waivers, or active CI tokens and cannot be removed.'
    );
  }

  project.environments.pull({ _id: environmentId });
  await project.save();
}
