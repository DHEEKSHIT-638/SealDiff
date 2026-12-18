import { z } from 'zod';

export const registerBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required.').max(100, 'Name is too long.'),
    email: z
      .string()
      .trim()
      .email('Valid email address is required (e.g. name@example.com).')
      .max(254, 'Email is too long.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.')
  })
  .strict();

export const loginBodySchema = z
  .object({
    email: z
      .string()
      .trim()
      .email('Valid email address is required (e.g. name@example.com).')
      .max(254),
    password: z.string().min(1, 'Password is required.').max(128)
  })
  .strict();
