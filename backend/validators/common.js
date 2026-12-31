import { z } from 'zod';

export const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
export const idParam = { params: z.object({ id }) };
export const text = (max, label = 'This field') => z.string().trim().min(1, `${label} is required`).max(max, `${label} can have at most ${max} characters`);
export const optText = (max) => z.string().trim().max(max, `Use at most ${max} characters`).optional();
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const phone = z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, 'Enter a valid phone number');
export const optPhone = z.union([z.literal(''), phone]).optional();
export const password = z.string().min(10, 'Use at least 10 characters').max(72, 'Use at most 72 characters')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Include at least one letter and one number');
export const httpUrl = z.string().trim().max(1000).refine((v) => { try { return ['http:', 'https:'].includes(new URL(v).protocol); } catch { return false; } }, 'Enter a full link starting with https://');
export const nullableId = z.union([id, z.literal('').transform(() => null), z.null()]).optional();
export const nullableDate = z.union([z.literal('').transform(() => null), z.null(), z.coerce.date()]).optional();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD').optional();
export const range = { from: day, to: day };
export const listQuery = (extra = {}) => z.object({
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(), ...range, ...extra,
  // Checked against the table's own columns in services/tables.
  searchField: z.string().max(60).optional(), sort: z.string().max(400).optional(), filter: z.string().max(20_000, 'The filter is too long').optional(),
});
export const format = z.enum(['xlsx', 'csv']).default('xlsx');
