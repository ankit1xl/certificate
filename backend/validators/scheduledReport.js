/* featureos:scheduled-reports-module@1.0.8 */
import { z } from 'zod';
import { id, idParam } from './common.js';

export const LIMITS = { recipients: 50, partners: 50, people: 500, customDays: 180, name: 80, subject: 150, note: 1000, rowLimits: [10, 25, 50, 100, 200] };
const zone = z.string().max(60).refine((v) => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true; } catch { return false; } }, 'Choose a time zone from the list');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD').refine((v) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v); }, 'This date does not exist');
const oneLine = (max, what) => z.string().trim().max(max, `${what} can have at most ${max} characters`).transform((v) => v.replace(/\s+/g, ' ')).default('');
const unique = (list) => [...new Set(list)];

const schedule = z.object({
  every: z.enum(['daily', 'weekly', 'monthly'], 'Choose how often to send it'), days: z.array(z.number().int().min(0).max(6)).max(7).default([]).transform((d) => unique(d).sort()),
  dayOfMonth: z.union([z.literal('last'), z.number().int().min(1).max(31)], 'Choose a day from 1 to 31, or the last day').default(1), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.'), timezone: zone,
}).refine((s) => s.every === 'monthly' || s.days.length > 0, { path: ['days'], message: 'Choose at least one day.' });
const loginHistory = z.object({
  dates: z.enum(['report', 'last30', 'custom']).default('report'), from: day.nullish().transform((v) => v ?? null), to: day.nullish().transform((v) => v ?? null),
  products: z.array(z.string().max(40)).max(10).default([]), results: z.enum(['success', 'failed', 'both']).default('success'), extras: z.array(z.enum(['device', 'country', 'duration'])).max(3).default([]),
}).superRefine((l, ctx) => {
  if (l.dates !== 'custom') return;
  const say = (message) => ctx.addIssue({ code: 'custom', path: ['from'], message });
  if (!l.from || !l.to) say('Choose both a start and an end date.');
  else if (l.from > l.to) say('The start date is after the end date.');
  else if ((new Date(l.to) - new Date(l.from)) / 86_400_000 >= LIMITS.customDays) say(`Choose ${LIMITS.customDays} days or fewer.`);
});
const about = z.object({
  mode: z.enum(['all', 'chosen']).default('all'), partners: z.array(id).max(LIMITS.partners, `Choose ${LIMITS.partners} partners or fewer.`).default([]).transform(unique), people: z.array(id).max(LIMITS.people, `Choose ${LIMITS.people} people or fewer.`).default([]).transform(unique),
}).transform((a) => (a.mode === 'all' ? { mode: 'all', partners: [], people: [] } : a));

const address = z.string().trim().toLowerCase().max(254);
/** What a preview, a count or a test accepts: a report that is not finished yet. */
const fields = {
  name: oneLine(LIMITS.name, 'The name'), about: about.default({ mode: 'all', partners: [], people: [] }), sections: z.array(z.string().max(40)).max(40).default([]).transform(unique),
  rowLimits: z.record(z.string().max(40), z.number().refine((n) => LIMITS.rowLimits.includes(n), 'Choose one of the listed row limits')).default({}), loginHistory: loginHistory.nullish().transform((v) => v ?? null),
  recipients: z.array(address).max(500).default([]).transform(unique), schedule, subject: oneLine(LIMITS.subject, 'The subject'), note: z.string().trim().max(LIMITS.note, `The note can have at most ${LIMITS.note} characters`).default(''),
  formats: z.object({ pdf: z.boolean().default(false), xlsx: z.boolean().default(false) }).default({ pdf: true, xlsx: true }), skipWhenEmpty: z.boolean().default(false),
};
const draft = z.object(fields);
const full = z.object({ ...fields, state: z.enum(['on', 'off']).optional() }).superRefine((r, ctx) => {
  const say = (path, message) => ctx.addIssue({ code: 'custom', path: path.split('.'), message });
  if (!r.name) say('name', 'Give the report a name.');
  if (!r.recipients.length) say('recipients', 'Add at least one email address.');
  else if (r.recipients.length > LIMITS.recipients) say('recipients', `A report can go to ${LIMITS.recipients} people at most. For more, use one mailing list address.`);
  const wrong = r.recipients.filter((e) => !z.email().safeParse(e).success);
  if (wrong.length) say('recipients', `${wrong.slice(0, 3).map((e) => `"${e}"`).join(', ')} ${wrong.length > 1 ? 'are not email addresses.' : 'is not an email address.'}`);
  if (!r.formats.pdf && !r.formats.xlsx) say('formats', 'Choose PDF, Excel, or both.');
});

const token = z.object({ token: z.string().regex(/^[\w-]{20,100}$/, 'This link does not work.') });
export const save = { body: full };
export const update = { ...idParam, body: full };
export const one = idParam;
export const file = { params: z.object({ id, kind: z.enum(['pdf', 'xlsx']) }) };
export const state = { ...idParam, body: z.object({ state: z.enum(['on', 'off']) }) };
/** A draft, or the id of a saved report. */
export const preview = { body: z.object({ id: id.optional(), report: draft.optional(), kind: z.enum(['email', 'pdf', 'xlsx']) }).refine((b) => b.id || b.report, { path: ['report'], message: 'Send a report to preview.' }) };
export const report = { body: z.object({ report: draft }) };
export const scheduleOnly = { body: z.object({ schedule, name: fields.name, subject: fields.subject, about: fields.about }) };
const search = z.string().trim().max(100).optional();
const paging = { search, page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };
const blank = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());
export const list = { query: z.object({ ...paging, state: blank(z.enum(['on', 'off'])) }) };
export const sends = { query: z.object({ ...paging, report: blank(id), status: blank(z.enum(['sending', 'sent', 'partial', 'failed', 'skipped', 'not_configured', 'stopped'])) }) };
export const people = { query: z.object({ search, partner: blank(id), left: z.string().optional().transform((v) => v === 'true') }) };
export const partners = { query: z.object({ search }) };
export const link = { params: token };
export const linkFile = { params: token.extend({ kind: z.enum(['pdf', 'xlsx']) }) };
