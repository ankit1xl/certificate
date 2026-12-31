// featureos:global-header@1.0.0
import { z } from 'zod';
import { normalize } from '../services/search/normalize.js';
import { idParam } from './common.js';

const q = z.string().trim().max(200, 'Search for at most 200 characters');
const many = z.union([z.string(), z.array(z.string())]).default([]).transform((v) => [...new Set([v].flat())].filter((x) => x && x.length <= 100).slice(0, 50));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const realDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export const palette = { query: z.object({
  q: q.refine((v) => normalize(v), 'Type something to search for'),
  module: z.string().trim().max(60).optional(),
  perGroup: z.coerce.number().int().min(1).max(10).default(3),
}) };
export const search = { query: z.object({
  // An empty search is a page state, not an error.
  q: q.default(''), module: many, type: many, status: many,
  date: z.unknown().optional().transform((v) => (['7', '30', '90', 'custom'].includes(v) ? v : '')),
  from: z.unknown().optional(), to: z.unknown().optional(),
  sort: z.enum(['relevance', 'newest', 'oldest'], 'Sort by relevance, newest or oldest').default('relevance'),
  page: z.coerce.number('Enter a page number').int().min(1).max(100_000).default(1),
}).superRefine((v, ctx) => {
  if (v.date !== 'custom') return;
  const fail = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  for (const k of ['from', 'to']) {
    if (!realDay(v[k])) fail(k, 'Enter a valid date (YYYY-MM-DD)');
    else if (v[k] > today()) fail(k, 'The date cannot be in the future');
  }
  if (realDay(v.from) && realDay(v.to) && v.to < v.from) fail('to', 'The end date must not be before the start date');
}) };
export const notifications = { query: z.object({
  filter: z.enum(['all', 'unread']).default('all'),
  cursor: z.string().regex(/^\d{1,14}_[a-f\d]{24}$/, 'The page link is not valid').transform((v) => { const [at, id] = v.split('_'); return { at: Number(at), id }; }).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}) };
export { idParam };
