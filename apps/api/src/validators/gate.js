import { z } from 'zod';
import { createSnapshotBodySchema } from './snapshot.js';

export const gateCheckBodySchema = createSnapshotBodySchema
  .extend({
    environment: z.string().trim().min(1, 'Target environment is required.').max(80)
  })
  .strict();
