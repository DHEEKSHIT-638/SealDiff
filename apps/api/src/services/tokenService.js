import { createHash, randomBytes } from 'node:crypto';
import { encodeBase64Url } from '@sealdiff/core';
import { ApiToken } from '../models/ApiToken.js';
import { activeDemoFilter } from '../models/helpers.js';
import { assertValidObjectId } from '../validators/common.js';
import { AppError } from '../middleware/errorHandler.js';
import { getOwnedProjectDoc } from './projectService.js';

export const CI_TOKEN_PREFIX = 'sdl_tok_';

export function hashApiToken(plaintextToken) {
  return createHash('sha256').update(plaintextToken, 'utf8').digest('hex');
}

export function serializeTokenMetadata(doc) {
  return {
    id: String(doc._id),
    projectId: String(doc.projectId),
    name: doc.name,
    scopes: doc.scopes,
    allowedEnvironmentIds: (doc.allowedEnvironmentIds || []).map(String),
    lastUsedAt: doc.lastUsedAt || null,
    revokedAt: doc.revokedAt || null,
    createdAt: doc.createdAt
  };
}

/**
 * Generates a high-entropy 32-byte CI bearer token, stores only its SHA-256 hash,
 * and returns the plaintext token exactly once.
 */
export async function createApiToken({ ownerId, projectId, name, allowedEnvironmentIds }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  if (project.status !== 'ready') {
    throw new AppError(
      422,
      'KEY_SETUP_REQUIRED',
      'Project key verifier must be initialized before creating CI tokens.'
    );
  }

  const validEnvIds = new Set(project.environments.map((env) => String(env._id)));
  for (const envId of allowedEnvironmentIds) {
    if (!validEnvIds.has(envId)) {
      throw new AppError(
        422,
        'INVALID_ENVIRONMENT_REFERENCE',
        'Token references an environment that does not belong to this project.'
      );
    }
  }

  const dedupedEnvIds = Array.from(new Set(allowedEnvironmentIds));
  const rawBytes = new Uint8Array(randomBytes(32));
  const plaintextToken = `${CI_TOKEN_PREFIX}${encodeBase64Url(rawBytes)}`;
  const tokenHash = hashApiToken(plaintextToken);

  const created = await ApiToken.create({
    projectId: project._id,
    name: name.trim(),
    tokenHash,
    scopes: ['gate:check'],
    allowedEnvironmentIds: dedupedEnvIds,
    createdBy: ownerId
  });

  return {
    tokenId: String(created._id),
    token: plaintextToken,
    metadata: serializeTokenMetadata(created)
  };
}

export async function listApiTokens({ ownerId, projectId }) {
  const project = await getOwnedProjectDoc(ownerId, projectId);
  const docs = await ApiToken.find({
    projectId: project._id,
    ...activeDemoFilter()
  })
    .select('-tokenHash')
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  return docs.map(serializeTokenMetadata);
}

export async function revokeApiToken({ ownerId, projectId, tokenId }) {
  assertValidObjectId(tokenId, 'tokenId');
  const project = await getOwnedProjectDoc(ownerId, projectId);

  const tokenDoc = await ApiToken.findOne({
    _id: tokenId,
    projectId: project._id,
    ...activeDemoFilter()
  });

  if (!tokenDoc) {
    throw new AppError(404, 'NOT_FOUND', 'CI token not found.');
  }

  if (!tokenDoc.revokedAt) {
    tokenDoc.revokedAt = new Date();
    await tokenDoc.save();
  }
}
