import { z } from 'zod';
import { VARIABLE_NAME_REGEX } from '@sealdiff/core';
import { objectIdStringSchema } from './common.js';

export const ALLOWED_FINDING_CODES = [
  'MISSING',
  'EMPTY',
  'PLACEHOLDER',
  'LOCALHOST',
  'SHARED_SECRET',
  'MISMATCH',
  'MUST_DIFFER',
  'HASH_CUT',
  'DUPLICATE_KEY',
  'WHITESPACE'
];

export const createWaiverBodySchema = z
  .object({
    environmentId: objectIdStringSchema,
    variableName: z.string().regex(VARIABLE_NAME_REGEX, 'Invalid variable name.'),
    findingCode: z.enum(ALLOWED_FINDING_CODES),
    findingFingerprint: z
      .string()
      .trim()
      .min(1, 'findingFingerprint is required.')
      .max(512, 'findingFingerprint is too long.'),
    reason: z
      .string()
      .trim()
      .min(3, 'Waiver reason must be at least 3 characters.')
      .max(300, 'Waiver reason must be at most 300 characters.')
  })
  .strict();
