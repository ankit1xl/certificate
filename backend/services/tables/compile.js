// featureos:table-standard-format1@1.8.2
import { z } from 'zod';
import AppError from '../../utils/AppError.js';
import { escapeRegex } from '../../utils/query.js';

export const MAX_DEPTH = 3;
export const MAX_CONDITIONS = 30;
const MAX_SORTS = 5;
const DAY = 86_400_000;
const IST_OFFSET = 5.5 * 3_600_000; // India has no daylight saving, so the offset is constant.

export const invalid = (message) => new AppError(422, message, { code: 'VALIDATION' });

// Each compiler returns { pos, neg }: a MongoDB operator object, and whether the condition is its opposite.
// Opposites are applied to the whole match, so "is not X" also keeps rows where the value is missing.
const yes = (pos) => ({ pos, neg: false });
const no = (pos) => ({ pos, neg: true });
const FILLED = { $nin: [null, ''] };

const textValue = (col, value) => {
  const parsed = z.string().trim().min(1).max(200).safeParse(value);
  if (!parsed.success) throw invalid(`Enter some text (at most 200 characters) for "${col.label}"`);
  return escapeRegex(parsed.data);
};
const numberValue = (col, value) => {
  const parsed = z.union([z.number(), z.string().trim().regex(/^-?\d+(\.\d+)?$/).transform(Number)]).safeParse(value);
  if (!parsed.success || Math.abs(parsed.data) > Number.MAX_SAFE_INTEGER / 100) throw invalid(`Enter a number for "${col.label}"`);
  return col.type === 'money' ? Math.round(parsed.data * 100) : parsed.data;
};
const dayStart = (col, value) => {
  const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00.000Z`) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) throw invalid(`Enter a date as YYYY-MM-DD for "${col.label}"`);
  return time - IST_OFFSET;
};
const pair = (col, value, read) => {
  if (!Array.isArray(value) || value.length !== 2) throw invalid(`Enter a start and an end value for "${col.label}"`);
  const [a, b] = value.map((v) => read(col, v));
  if (a > b) throw invalid(`The start value must not be after the end value for "${col.label}"`);
  return [a, b];
};
const enumValues = (col, value) => {
  const known = new Set(col.options.map((o) => o.value));
  if (!Array.isArray(value) || !value.length || value.length > known.size) throw invalid(`Choose at least one option for "${col.label}"`);
  const wrong = value.find((v) => !known.has(v));
  if (wrong !== undefined) throw invalid(`"${String(wrong).slice(0, 60)}" is not an option for "${col.label}"`);
  return value;
};

const regex = (source) => ({ $regex: source, $options: 'i' });
const blank = { empty: () => no(FILLED), not_empty: () => yes(FILLED) };
const text = {
  contains: (c, v) => yes(regex(textValue(c, v))), not_contains: (c, v) => no(regex(textValue(c, v))),
  equals: (c, v) => yes(regex(`^${textValue(c, v)}$`)), not_equals: (c, v) => no(regex(`^${textValue(c, v)}$`)),
  starts_with: (c, v) => yes(regex(`^${textValue(c, v)}`)), ends_with: (c, v) => yes(regex(`${textValue(c, v)}$`)), ...blank,
};
const number = {
  eq: (c, v) => yes({ $eq: numberValue(c, v) }), ne: (c, v) => no({ $eq: numberValue(c, v) }),
  gt: (c, v) => yes({ $gt: numberValue(c, v) }), gte: (c, v) => yes({ $gte: numberValue(c, v) }),
  lt: (c, v) => yes({ $lt: numberValue(c, v) }), lte: (c, v) => yes({ $lte: numberValue(c, v) }),
  between: (c, v) => { const [a, b] = pair(c, v, numberValue); return yes({ $gte: a, $lte: b }); }, ...blank,
};
const span = (from, to) => yes({ $gte: new Date(from), $lt: new Date(to) });
const date = {
  on: (c, v) => { const d = dayStart(c, v); return span(d, d + DAY); },
  before: (c, v) => yes({ $lt: new Date(dayStart(c, v)) }), after: (c, v) => yes({ $gte: new Date(dayStart(c, v) + DAY) }),
  between: (c, v) => { const [a, b] = pair(c, v, dayStart); return span(a, b + DAY); },
  // Today counts as the first of the last N days.
  last_days: (c, v) => {
    const days = numberValue({ label: c.label }, v);
    if (!Number.isInteger(days) || days < 1 || days > 3650) throw invalid(`Enter between 1 and 3650 days for "${c.label}"`);
    const tomorrow = (Math.floor((Date.now() + IST_OFFSET) / DAY) + 1) * DAY - IST_OFFSET;
    return span(tomorrow - days * DAY, tomorrow);
  },
  ...blank,
};
const OPS = {
  text, number, money: number, percent: number, date, datetime: date,
  enum: {
    in: (c, v) => { const values = enumValues(c, v); return { ...yes({ $in: values }), values }; },
    not_in: (c, v) => { const values = enumValues(c, v); return { ...no({ $in: values }), values }; },
  },
  boolean: {
    is: (c, v) => {
      if (![true, false, 'true', 'false'].includes(v)) throw invalid(`Choose yes or no for "${c.label}"`);
      // A missing flag counts as "no".
      return String(v) === 'true' ? yes({ $eq: true }) : no({ $eq: true });
    },
  },
};

const groupShape = z.strictObject({ match: z.enum(['all', 'any']), conditions: z.array(z.record(z.string(), z.unknown())).max(MAX_CONDITIONS) });
const leafShape = z.strictObject({ field: z.string().min(1).max(60), op: z.string().min(1).max(20), value: z.unknown().optional() });
const isGroup = (node) => node !== null && typeof node === 'object' && 'conditions' in node;

/** Parses the condition tree into { match, conditions } where every leaf is { col, pos, neg, values }. */
export function parseFilter(input, column) {
  if (input === undefined || input === null || input === '') return null;
  let tree = input;
  if (typeof input === 'string') {
    try { tree = JSON.parse(input); } catch { throw invalid('The filter is not valid JSON'); }
  }
  let nodes = 0;
  const group = (node, depth) => {
    if (depth > MAX_DEPTH) throw invalid(`Filters can be nested at most ${MAX_DEPTH} levels deep`);
    const parsed = groupShape.safeParse(node);
    if (!parsed.success) throw invalid(`Each filter group needs "match" (all or any) and a list of at most ${MAX_CONDITIONS} conditions`);
    return { match: parsed.data.match, conditions: parsed.data.conditions.map((child) => {
      nodes += 1;
      if (nodes > MAX_CONDITIONS) throw invalid(`Use at most ${MAX_CONDITIONS} filter conditions`);
      return isGroup(child) ? group(child, depth + 1) : leaf(child);
    }) };
  };
  const leaf = (node) => {
    const parsed = leafShape.safeParse(node);
    if (!parsed.success) throw invalid('Each filter condition needs a field, an op and a value');
    const { field, op, value } = parsed.data;
    const col = column(field, 'filterable');
    const compile = Object.hasOwn(OPS[col.type], op) ? OPS[col.type][op] : null;
    if (!compile) throw invalid(`"${op}" cannot be used to filter "${col.label}"`);
    return { col, ...compile(col, value) };
  };
  return group(tree, 1);
}

const same = (a, b) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);
const CHECKS = {
  $eq: (v, x) => same(v, x), $in: (v, x) => x.some((y) => same(v, y)), $nin: (v, x) => !x.some((y) => same(v, y)),
  $gt: (v, x) => v !== null && v > x, $gte: (v, x) => v !== null && v >= x, $lt: (v, x) => v !== null && v < x, $lte: (v, x) => v !== null && v <= x,
  $regex: (v, x, { $options }) => typeof v === 'string' && new RegExp(x, $options).test(v), $options: () => true,
};
/** The same operator objects MongoDB gets, checked against one value in memory. null stands for a missing value. */
export const matches = (value, pos) => Object.entries(pos).every(([op, x]) => CHECKS[op](value, x, pos));

/** "key:asc,key2:desc" to [{ col, dir }]. */
export function parseSort(input, column) {
  if (!input) return [];
  const parts = input.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length > MAX_SORTS) throw invalid(`Sort by at most ${MAX_SORTS} columns`);
  const seen = new Map();
  for (const part of parts) {
    const [key, dir = 'asc', extra] = part.split(':');
    if (extra !== undefined || !['asc', 'desc'].includes(dir)) throw invalid(`"${part.slice(0, 60)}" is not a sort. Use column:asc or column:desc`);
    if (!seen.has(key)) seen.set(key, { col: column(key, 'sortable'), dir: dir === 'asc' ? 1 : -1 });
  }
  return [...seen.values()];
}
