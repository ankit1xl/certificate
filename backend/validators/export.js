// featureos:export-anywhere@1.0.1
import { z } from 'zod';
import { FORMATS } from '../services/export/formats.js';
import { idParam } from './common.js';

const key = z.string().regex(/^[a-z][a-z-]{1,60}$/, 'Unknown source');
const maybe = (schema) => z.preprocess((v) => (v === null || v === '' ? undefined : v), schema.optional());
const options = z.object({
  delimiter: z.enum(['comma', 'semicolon', 'tab', 'pipe']).optional(),
  encoding: z.enum(['utf-8-bom', 'utf-8', 'windows-1252']).default('utf-8-bom'),
  dateFormat: z.enum(['iso', 'dmy', 'mdy']).default('iso'),
  orientation: z.enum(['auto', 'landscape', 'portrait']).default('auto'),
  compression: z.enum(['snappy', 'zstd', 'gzip', 'none']).default('snappy'),
  bundle: z.array(z.enum(['xlsx', 'csv', 'json', 'pdf'])).max(4).default(['xlsx', 'csv', 'pdf']),
  sheetPerGroup: z.boolean().default(false), cover: z.boolean().default(true), compress: z.boolean().default(false),
});
const body = z.object({
  source: key,
  scope: z.enum(['filtered', 'all', 'selected'], 'Choose what to export'),
  format: z.enum(Object.keys(FORMATS), 'Choose a file format'),
  columns: z.array(z.string().min(1).max(60)).min(1, 'Pick at least one column').max(200),
  // The table engine checks the contents of the query; it is the only place that knows the columns.
  query: z.object({
    search: maybe(z.string().max(100)), searchField: maybe(z.string().max(60)), sort: maybe(z.string().max(400)),
    filter: maybe(z.union([z.string().max(20_000), z.record(z.string(), z.unknown())])), params: maybe(z.record(z.string().max(60), z.union([z.string().max(300), z.number(), z.boolean(), z.null()]))),
  }).default({}),
  ids: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier')).max(10_000, 'Select at most 10,000 rows').default([]),
  options: options.prefault({}),
}).superRefine((v, ctx) => {
  if (v.format === 'zip' && !v.options.bundle.length) ctx.addIssue({ code: 'custom', path: ['options', 'bundle'], message: 'Pick at least one format for the archive' });
}).transform((v) => (v.format === 'zip' ? { ...v, options: { ...v.options, compress: false } } : v)); // a zip is already compressed

export const create = { body };
export const count = { body };
export const source = { params: z.object({ key }) };
export const job = idParam;
export const token = { params: z.object({ token: z.string().regex(/^[\w-]{10,64}$/, 'Unknown preview') }) };
