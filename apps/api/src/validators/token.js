import { z } from 'zod';
import { objectIdStringSchema } from './common.js';

export const createTokenBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Token name is required.')
      .max(80, 'Token name must be at most 80 characters.'),
    allowedEnvironmentIds: z
      .array(objectIdStringSchema)
      .min(1, 'Select at least one allowed environment.')
      .max(6, 'Cannot exceed 6 environments.')
  })
  .strict();
