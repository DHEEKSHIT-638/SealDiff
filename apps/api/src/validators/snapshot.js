import { z } from 'zod';
import {
  HEX64_REGEX,
  MAX_PARSED_VARIABLES,
  VARIABLE_NAME_REGEX
} from '@sealdiff/core';

const strictFlagsSchema = z
  .object({
    empty: z.boolean(),
    placeholder: z.boolean(),
    localhost: z.boolean(),
    whitespace: z.boolean(),
    hashCut: z.boolean()
  })
  .strict();

const strictEntrySchema = z
  .object({
    name: z.string().regex(VARIABLE_NAME_REGEX, 'Invalid variable name.'),
    seal: z.string().regex(HEX64_REGEX, 'Seal must be 64 lowercase hexadecimal characters.'),
    flags: strictFlagsSchema
  })
  .strict();

const strictDuplicateSchema = z
  .object({
    name: z.string().regex(VARIABLE_NAME_REGEX, 'Invalid duplicate variable name.'),
    count: z.number().int().min(2).max(10000)
  })
  .strict();

export const createSnapshotBodySchema = z
  .object({
    source: z.enum(['browser', 'cli']),
    entries: z
      .array(strictEntrySchema)
      .max(MAX_PARSED_VARIABLES, `Maximum ${MAX_PARSED_VARIABLES} entries allowed.`)
      .superRefine((entries, ctx) => {
        const seen = new Set();
        for (let i = 0; i < entries.length; i += 1) {
          if (seen.has(entries[i].name)) {
            ctx.addIssue({
              code: 'custom',
              path: [i, 'name'],
              message: 'Duplicate variable name in snapshot entries.'
            });
            return;
          }
          seen.add(entries[i].name);
        }
      }),
    duplicates: z.array(strictDuplicateSchema).max(MAX_PARSED_VARIABLES).default([])
  })
  .strict();
