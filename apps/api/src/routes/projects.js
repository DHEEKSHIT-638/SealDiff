import { Router } from 'express';
import { createRequireSession } from '../middleware/auth.js';
import { parseStrictBody } from '../validators/common.js';
import {
  createEnvironmentBodySchema,
  createProjectBodySchema,
  keyCheckBodySchema,
  renameProjectBodySchema,
  updateEnvironmentBodySchema
} from '../validators/project.js';
import { createSnapshotBodySchema } from '../validators/snapshot.js';
import { assertValidVariableName, upsertRuleBodySchema } from '../validators/rule.js';
import { createTokenBodySchema } from '../validators/token.js';
import { createWaiverBodySchema } from '../validators/waiver.js';
import {
  addEnvironment,
  createProject,
  deleteEnvironment,
  getProject,
  initializeKeyCheck,
  listProjects,
  renameProject,
  updateEnvironment
} from '../services/projectService.js';
import { createSnapshot, getProjectMatrix, getSnapshotHistory } from '../services/snapshotService.js';
import { deleteRule, upsertRule } from '../services/ruleService.js';
import { createApiToken, listApiTokens, revokeApiToken } from '../services/tokenService.js';
import { createWaiver, deleteWaiver, listWaivers } from '../services/waiverService.js';

/**
 * Creates the /api/v1/projects router (all routes require authenticated owner session).
 * @param {{ jwtSecret: string }} config
 */
export function createProjectsRouter(config) {
  const router = Router();
  const requireSession = createRequireSession(config.jwtSecret);

  router.use(requireSession);

  router.get('/', async (req, res, next) => {
    try {
      const projects = await listProjects(req.user.id);
      res.status(200).json({ projects });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseStrictBody(createProjectBodySchema, req.body);
      const project = await createProject({ ownerId: req.user.id, name: body.name });
      res.status(201).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:projectId', async (req, res, next) => {
    try {
      const project = await getProject({
        ownerId: req.user.id,
        projectId: req.params.projectId
      });
      res.status(200).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:projectId', async (req, res, next) => {
    try {
      const body = parseStrictBody(renameProjectBodySchema, req.body);
      const project = await renameProject({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        name: body.name
      });
      res.status(200).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:projectId/key-check', async (req, res, next) => {
    try {
      const body = parseStrictBody(keyCheckBodySchema, req.body);
      const project = await initializeKeyCheck({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        keyCheck: body.keyCheck
      });
      res.status(200).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:projectId/environments', async (req, res, next) => {
    try {
      const body = parseStrictBody(createEnvironmentBodySchema, req.body);
      const project = await addEnvironment({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        name: body.name,
        isProtected: body.protected
      });
      res.status(201).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:projectId/environments/:environmentId', async (req, res, next) => {
    try {
      const body = parseStrictBody(updateEnvironmentBodySchema, req.body);
      const project = await updateEnvironment({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        environmentId: req.params.environmentId,
        updates: body
      });
      res.status(200).json({ project });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:projectId/environments/:environmentId', async (req, res, next) => {
    try {
      await deleteEnvironment({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        environmentId: req.params.environmentId
      });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post('/:projectId/environments/:environmentId/snapshots', async (req, res, next) => {
    try {
      const body = parseStrictBody(createSnapshotBodySchema, req.body);
      const snapshot = await createSnapshot({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        environmentId: req.params.environmentId,
        payload: body
      });
      res.status(201).json({ snapshot });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:projectId/matrix', async (req, res, next) => {
    try {
      const matrix = await getProjectMatrix({
        ownerId: req.user.id,
        projectId: req.params.projectId
      });
      res.status(200).json(matrix);
    } catch (err) {
      next(err);
    }
  });

  router.put('/:projectId/rules/:variableName', async (req, res, next) => {
    try {
      const variableName = assertValidVariableName(req.params.variableName);
      const body = parseStrictBody(upsertRuleBodySchema, req.body);
      const rule = await upsertRule({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        variableName,
        requiredIn: body.requiredIn,
        relation: body.relation
      });
      res.status(200).json({ rule });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:projectId/rules/:variableName', async (req, res, next) => {
    try {
      const variableName = assertValidVariableName(req.params.variableName);
      await deleteRule({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        variableName
      });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/:projectId/tokens', async (req, res, next) => {
    try {
      const tokens = await listApiTokens({
        ownerId: req.user.id,
        projectId: req.params.projectId
      });
      res.status(200).json({ tokens });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:projectId/tokens', async (req, res, next) => {
    try {
      const body = parseStrictBody(createTokenBodySchema, req.body);
      const result = await createApiToken({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        name: body.name,
        allowedEnvironmentIds: body.allowedEnvironmentIds
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:projectId/tokens/:tokenId', async (req, res, next) => {
    try {
      await revokeApiToken({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        tokenId: req.params.tokenId
      });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/:projectId/snapshots', async (req, res, next) => {
    try {
      const environmentId =
        typeof req.query.environmentId === 'string' && req.query.environmentId.length > 0
          ? req.query.environmentId
          : undefined;
      const snapshots = await getSnapshotHistory({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        environmentId
      });
      res.status(200).json({ snapshots });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:projectId/waivers', async (req, res, next) => {
    try {
      const waivers = await listWaivers({
        ownerId: req.user.id,
        projectId: req.params.projectId
      });
      res.status(200).json({ waivers });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:projectId/waivers', async (req, res, next) => {
    try {
      const body = parseStrictBody(createWaiverBodySchema, req.body);
      const waiver = await createWaiver({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        ...body
      });
      res.status(201).json({ waiver });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:projectId/waivers/:waiverId', async (req, res, next) => {
    try {
      await deleteWaiver({
        ownerId: req.user.id,
        projectId: req.params.projectId,
        waiverId: req.params.waiverId
      });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
