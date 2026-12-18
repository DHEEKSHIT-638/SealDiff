import { Router } from 'express';
import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

/**
 * Health check router returning only liveness and database connection state.
 */
export function createHealthRouter() {
  const router = Router();

  router.get('/', (_req, res) => {
    const stateCode = mongoose.connection.readyState;
    res.status(200).json({
      status: 'ok',
      database: READY_STATE_LABELS[stateCode] || 'unknown'
    });
  });

  return router;
}
