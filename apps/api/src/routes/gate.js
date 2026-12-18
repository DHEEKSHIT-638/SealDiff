import { Router } from 'express';
import { requireGateToken } from '../middleware/gateAuth.js';
import { parseStrictBody } from '../validators/common.js';
import { gateCheckBodySchema } from '../validators/gate.js';
import { buildGateContext, evaluateGateCandidate } from '../services/gateService.js';

/**
 * Creates the token-scoped /api/v1/gate router (P0-B mandatory release gate).
 */
export function createGateRouter() {
  const router = Router();
  router.use(requireGateToken);

  router.get('/context', (req, res) => {
    const context = buildGateContext(req.gateAuth);
    res.status(200).json(context);
  });

  router.post('/check', async (req, res, next) => {
    try {
      const payload = parseStrictBody(gateCheckBodySchema, req.body);
      const decision = await evaluateGateCandidate({
        ...req.gateAuth,
        payload
      });
      res.status(200).json(decision);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
