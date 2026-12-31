// featureos:table-standard-format1@1.8.2
// Filter conditions shared by the filter drawer, the address bar, the server request and local tables.
import { date, money } from '@/lib/format';

const NUMBER = [['eq', 'is'], ['ne', 'is not'], ['gt', 'is more than'], ['gte', 'is at least'], ['lt', 'is less than'], ['lte', 'is at most'], ['between', 'is between'], ['empty', 'is empty'], ['not_empty', 'is not empty']];
const DATE = [['on', 'is on'], ['before', 'is before'], ['after', 'is after'], ['between', 'is between'], ['last_days', 'is in the last … days'], ['empty', 'is empty'], ['not_empty', 'is not empty']];
export const OPS = {
  text: [['contains', 'contains'], ['not_contains', 'does not contain'], ['equals', 'is exactly'], ['not_equals', 'is not'], ['starts_with', 'starts with'], ['ends_with', 'ends with'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  number: NUMBER, money: NUMBER, percent: NUMBER, date: DATE, datetime: DATE,
  enum: [['in', 'is any of'], ['not_in', 'is none of']],
  boolean: [['is', 'is']],
};
export const MAX_DEPTH = 3;
export const MAX_CONDITIONS = 30;
export const isNumeric = (type) => ['number', 'money', 'percent'].includes(type);
export const isDate = (type) => ['date', 'datetime'].includes(type);
export const isGroup = (c) => Array.isArray(c?.conditions);
export const needsValue = (op) => !['empty', 'not_empty'].includes(op);
const list = (v) => (Array.isArray(v) ? v : [v]);
const blank = (v) => v === '' || v == null;

let nextId = 0;
/** The id only keeps form rows apart while editing; it never leaves the drawer. */
export const newCondition = (column) => { nextId += 1; return { id: nextId, field: column.key, op: (OPS[column.type] ?? OPS.text)[0][0], value: '' }; };
export const newGroup = (column) => { nextId += 1; return { id: nextId, match: 'any', conditions: [newCondition(column)] }; };
export const withIds = (node) => { nextId += 1; return isGroup(node) ? { ...node, id: nextId, conditions: node.conditions.map(withIds) } : { ...node, id: nextId }; };

/** Nothing entered yet, so the condition is simply not used. */
export const isUnused = (c) => needsValue(c.op) && list(c.value).every(blank);
export function problemOf(c, type) {
  if (isUnused(c) || !needsValue(c.op)) return null;
  const values = list(c.value);
  if (c.op === 'between') {
    if (values.length < 2 || values.some(blank)) return 'Enter both values';
    if (isNumeric(type) ? Number(values[0]) > Number(values[1]) : values[0] > values[1]) return 'The first value must come before the second';
  }
  if (c.op === 'last_days' && !(Number.isInteger(Number(c.value)) && Number(c.value) > 0)) return 'Enter a whole number of days';
  if (isNumeric(type) && values.some((v) => !Number.isFinite(Number(v)))) return 'Enter a number';
  return null;
}
export const hasProblem = (node, types) => (isGroup(node) ? node.conditions.some((c) => hasProblem(c, types)) : Boolean(problemOf(node, types[node.field])));
/** Drops unused conditions, empty groups and form ids. Returns null when nothing is left. */
export function toQuery(node, types) {
  if (!isGroup(node)) {
    if (!types[node.field] || isUnused(node)) return null;
    const cast = (v) => (isNumeric(types[node.field]) || node.op === 'last_days' ? Number(v) : v);
    const value = Array.isArray(node.value) ? node.value.map(cast) : cast(node.value);
    return { field: node.field, op: node.op, ...(needsValue(node.op) && { value }) };
  }
  const conditions = node.conditions.map((c) => toQuery(c, types)).filter(Boolean);
  return conditions.length ? { match: node.match, conditions } : null;
}
export const countConditions = (node) => (!node ? 0 : isGroup(node) ? node.conditions.reduce((n, c) => n + countConditions(c), 0) : 1);
/** Reads the address bar. Anything that is not a filter is ignored. */
export function parseFilter(raw) {
  if (!raw) return null;
  const valid = (n, depth) => (isGroup(n) ? depth <= MAX_DEPTH && ['all', 'any'].includes(n.match) && n.conditions.every((c) => c && valid(c, depth + 1)) : typeof n.field === 'string' && typeof n.op === 'string');
  try { const f = JSON.parse(raw); return isGroup(f) && valid(f, 1) ? f : null; } catch { return null; }
}

const optionLabel = (column, v) => column.options?.find((o) => String(o.value) === String(v))?.label ?? String(v);
export function describe(c, columns) {
  if (isGroup(c)) return c.conditions.map((x) => describe(x, columns)).join(c.match === 'all' ? ' and ' : ' or ');
  const column = columns.find((x) => x.key === c.field);
  if (!column) return c.field;
  const show = (v) => (column.type === 'enum' ? optionLabel(column, v) : column.type === 'money' ? money(v * 100) : column.type === 'percent' ? `${v}%` : isDate(column.type) && c.op !== 'last_days' ? date(v) : String(v));
  if (column.type === 'boolean') return `${column.label}: ${optionLabel(column, c.value)}`;
  if (c.op === 'last_days') return `${column.label} is in the last ${c.value} days`;
  const op = OPS[column.type]?.find(([k]) => k === c.op)?.[1] ?? c.op;
  if (!needsValue(c.op)) return `${column.label} ${op}`;
  return `${column.label} ${op} ${list(c.value).map(show).join(c.op === 'between' ? ' and ' : ', ')}`;
}

// ---- local tables: the same rules, applied to rows already in the browser ----
const day = (v) => { const d = new Date(v); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function test(c, type, raw) {
  const values = raw == null || raw === '' ? [] : list(raw);
  if (c.op === 'empty') return values.length === 0;
  if (c.op === 'not_empty') return values.length > 0;
  if (type === 'enum') return (c.op === 'not_in') !== values.some((v) => c.value.map(String).includes(String(v)));
  if (type === 'boolean') return String(Boolean(raw)) === String(c.value);
  if (isNumeric(type)) {
    if (!values.length) return c.op === 'ne';
    const n = type === 'money' ? raw / 100 : Number(raw);
    return { eq: () => n === c.value, ne: () => n !== c.value, gt: () => n > c.value, gte: () => n >= c.value, lt: () => n < c.value, lte: () => n <= c.value, between: () => n >= c.value[0] && n <= c.value[1] }[c.op]?.() ?? true;
  }
  if (isDate(type)) {
    if (!values.length) return false;
    const d = day(raw);
    return { on: () => d === c.value, before: () => d < c.value, after: () => d > c.value, between: () => d >= c.value[0] && d <= c.value[1], last_days: () => new Date(raw) >= new Date(Date.now() - c.value * 864e5) && new Date(raw) <= new Date() }[c.op]?.() ?? true;
  }
  const s = values.join(' ').toLowerCase(); const q = String(c.value).toLowerCase();
  return { contains: () => s.includes(q), not_contains: () => !s.includes(q), equals: () => s === q, not_equals: () => s !== q, starts_with: () => s.startsWith(q), ends_with: () => s.endsWith(q) }[c.op]?.() ?? true;
}
const matches = (node, row, byKey) => {
  if (isGroup(node)) return node.match === 'any' ? node.conditions.some((c) => matches(c, row, byKey)) : node.conditions.every((c) => matches(c, row, byKey));
  const column = byKey[node.field];
  return column ? test(node, column.type, column.value(row)) : true;
};
const compare = (a, b) => {
  const none = (v) => v == null || v === '';
  if (none(a) || none(b)) return none(a) - none(b);
  return typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }) : a < b ? -1 : Number(a > b);
};
/** Text a person sees for a value, used by local search. */
const words = (column, row) => list(column.value(row) ?? '').map((v) => (column.options ? optionLabel(column, v) : String(v))).join(' ').toLowerCase();
export function queryRows(rows, columns, { search, searchField, filter, sort }) {
  const byKey = Object.fromEntries(columns.map((c) => [c.key, c]));
  const scope = columns.filter((c) => (searchField ? c.key === searchField : ['text', 'enum'].includes(c.type)));
  const q = search?.toLowerCase();
  const kept = rows.filter((r) => (!q || scope.some((c) => words(c, r).includes(q))) && (!filter || matches(filter, r, byKey)));
  const order = sort.filter((s) => byKey[s.key]);
  if (!order.length) return kept;
  const value = (r, key) => { const v = byKey[key].value(r); return isDate(byKey[key].type) && v ? new Date(v).getTime() : Array.isArray(v) ? v.join(' ') : v; };
  return kept.toSorted((a, b) => { for (const s of order) { const d = compare(value(a, s.key), value(b, s.key)); if (d) return s.dir === 'desc' ? -d : d; } return 0; });
}
