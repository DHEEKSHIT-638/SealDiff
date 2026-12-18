import { z } from 'zod';
import { VARIABLE_NAME_REGEX } from '@sealdiff/core';
import { objectIdStringSchema } from './common.js';
import { AppError } from '../middleware/errorHandler.js';

export const upsertRuleBodySchema = z
  .object({
    requiredIn: z.array(objectIdStringSchema).max(6),
    relation: z.enum(['any', 'match', 'differ'])
  })
  .strict();

/**
 * Validates the `:variableName` URL parameter.
 * @param {unknown} variableName
 * @returns {string}
 */
export function assertValidVariableName(variableName) {
  if (typeof variableName !== 'string' || !VARIABLE_NAME_REGEX.test(variableName)) {
    throw new AppError(400, 'VALIDATION_FAILED', 'Invalid variable name parameter.');
  }
  return variableName;
}
