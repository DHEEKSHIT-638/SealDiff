import { ApiToken } from '../models/ApiToken.js';
import { Project } from '../models/Project.js';
import { activeDemoFilter } from '../models/helpers.js';
import { hashApiToken } from '../services/tokenService.js';
import { AppError } from './errorHandler.js';

/**
 * Authenticates Bearer CI token for /api/v1/gate/* routes only.
 * Rejects missing, unknown, revoked, or expired tokens with 401.
 */
export async function requireGateToken(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'CI bearer token is required.');
    }

    const plaintextToken = authHeader.slice('Bearer '.length).trim();
    if (!plaintextToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'CI bearer token is required.');
    }

    const tokenHash = hashApiToken(plaintextToken);
    const tokenDoc = await ApiToken.findOne({
      tokenHash,
      revokedAt: null,
      ...activeDemoFilter()
    });

    if (!tokenDoc || !Array.isArray(tokenDoc.scopes) || !tokenDoc.scopes.includes('gate:check')) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or revoked CI token.');
    }

    const project = await Project.findOne({
      _id: tokenDoc.projectId,
      ...activeDemoFilter()
    });

    if (!project || project.status !== 'ready' || !project.keyCheck) {
      throw new AppError(
        422,
        'GATE_CONTEXT_UNAVAILABLE',
        'Project key verifier is not ready for gate evaluation.'
      );
    }

    req.gateAuth = { tokenDoc, project };
    next();
  } catch (err) {
    next(err);
  }
}
