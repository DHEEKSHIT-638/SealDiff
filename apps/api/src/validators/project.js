import { z } from 'zod';
import { HEX64_REGEX } from '@sealdiff/core';
import { slugifyName } from '../models/helpers.js';

export const createProjectBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Project name is required.')
      .max(80, 'Project name must be at most 80 characters.')
      .refine((val) => slugifyName(val).length >= 1, {
        message: 'Project name must contain alphanumeric characters.'
      })
  })
  .strict();

export const renameProjectBodySchema = createProjectBodySchema;

export const keyCheckBodySchema = z
  .object({
    keyCheck: z
      .string()
      .regex(HEX64_REGEX, 'keyCheck must be a 64-character lowercase hexadecimal string.')
  })
  .strict();

export const createEnvironmentBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Environment name is required.')
      .max(40, 'Environment name must be at most 40 characters.')
      .refine((val) => slugifyName(val).length >= 1, {
        message: 'Environment name must contain alphanumeric characters.'
      }),
    protected: z.boolean().optional().default(false)
  })
  .strict();

export const updateEnvironmentBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .refine((val) => slugifyName(val).length >= 1, {
        message: 'Environment name must contain alphanumeric characters.'
      })
      .optional(),
    order: z.number().int().min(0).max(50).optional(),
    protected: z.boolean().optional()
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined || data.order !== undefined || data.protected !== undefined,
    { message: 'At least one environment field must be provided.' }
  );
