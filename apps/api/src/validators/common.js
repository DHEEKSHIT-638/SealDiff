import mongoose from 'mongoose';
import { z } from 'zod';
import { FORBIDDEN_PAYLOAD_FIELDS } from '@sealdiff/core';
import { AppError } from '../middleware/errorHandler.js';

const FORBIDDEN_KEY_SET = new Set(FORBIDDEN_PAYLOAD_FIELDS);

/**
 * Recursively rejects forbidden raw-value/file/key properties and MongoDB `$` operators.
 * Never logs or echoes submitted values.
 * @param {unknown} node
 * @param {string} [currentPath='body']
 */
export function assertNoForbiddenOrOperatorKeys(node, currentPath = 'body') {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      assertNoForbiddenOrOperatorKeys(node[i], `${currentPath}[${i}]`);
    }
    return;
  }

  if (!node || typeof node !== 'object') {
    return;
  }

  for (const key of Object.keys(node)) {
    if (key.startsWith('$')) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Operator keys are not permitted.', [
        { path: `${currentPath}.${key}`, message: 'Operator key is forbidden.' }
      ]);
    }
    if (FORBIDDEN_KEY_SET.has(key)) {
      throw new AppError(400, 'VALIDATION_FAILED', `Forbidden field "${key}" is not permitted.`, [
        { path: `${currentPath}.${key}`, message: 'Forbidden field is not permitted.' }
      ]);
    }
    assertNoForbiddenOrOperatorKeys(node[key], `${currentPath}.${key}`);
  }
}

/**
 * Validates that a string is a canonical 24-hex Mongo ObjectId.
 * @param {unknown} value
 * @param {string} [label='identifier']
 * @returns {string}
 */
export function assertValidObjectId(value, label = 'identifier') {
  if (
    typeof value !== 'string' ||
    !mongoose.Types.ObjectId.isValid(value) ||
    String(new mongoose.Types.ObjectId(value)) !== value
  ) {
    throw new AppError(400, 'INVALID_ID', `Invalid ${label}.`);
  }
  return value;
}

export const objectIdStringSchema = z
  .string()
  .refine(
    (val) =>
      mongoose.Types.ObjectId.isValid(val) && String(new mongoose.Types.ObjectId(val)) === val,
    { message: 'Must be a valid ObjectId.' }
  );

/**
 * Parses request body with a strict Zod schema after running forbidden/operator checks.
 * @template T
 * @param {z.ZodType<T>} schema
 * @param {unknown} payload
 * @returns {T}
 */
export function parseStrictBody(schema, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(400, 'VALIDATION_FAILED', 'Request body must be a JSON object.');
  }
  assertNoForbiddenOrOperatorKeys(payload);
  return schema.parse(payload);
}
