// featureos:table-standard-format1@1.8.2
import mongoose from 'mongoose';
import { z } from 'zod';
import { can } from '../../middleware/roleMiddleware.js';
import AppError, { notFound } from '../../utils/AppError.js';
import { contains, dateRange } from '../../utils/query.js';
import { invalid, matches, parseFilter, parseSort } from './compile.js';
import { SOURCES } from './sources.js';

export const SOURCE_KEYS = Object.keys(SOURCES);
export const MAX_IDS = 10_000;
const BATCH = 500;
const MAX_REF_SORT = 500_000;
const COLLATION = { locale: 'en', strength: 2 }; // sorts names without regard to upper or lower case
const NOT_PARAMS = ['page', 'limit', 'search', 'searchField', 'filter', 'sort'];

const maybe = (schema) => z.preprocess((v) => (v === null || v === '' ? undefined : v), schema.optional());
const inputShape = z.object({
  search: maybe(z.string('The search must be text').trim().max(100, 'Search for at most 100 characters')), searchField: maybe(z.string('Choose a column to search').max(60)),
  sort: maybe(z.string('The sort must be text').max(400)), filter: z.unknown().optional(), params: maybe(z.record(z.string(), z.unknown())),
  ids: maybe(z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier')).max(MAX_IDS, `Choose at most ${MAX_IDS} rows`)),
  page: maybe(z.coerce.number().int().min(1).max(1_000_000)), limit: maybe(z.coerce.number().int().min(1).max(100)),
});

function open(key, caller = {}) {
  const def = Object.hasOwn(SOURCES, key) ? SOURCES[key] : null;
  if (!def) throw notFound('Table');
  const scope = def.scope(caller);
  const columns = def.columns.map((c) => ({ ...c, locked: Boolean(c.needs) && !can(caller.user, c.needs) }));
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const column = (name, ability) => {
    const c = byKey.get(name);
    if (!c) throw invalid(`There is no column called "${String(name).slice(0, 60)}"`);
    if (c.locked) throw new AppError(403, `You do not have permission to use the column "${c.label}"`, { code: 'FORBIDDEN' });
    if (ability && c[ability] === false) throw invalid(`"${c.label}" cannot be used to ${ability === 'sortable' ? 'sort' : 'filter'}`);
    return c;
  };
  return { def, scope, columns, column };
}

/** The columns a caller can show, filter and sort. Text columns can also be used as searchField. `required` names the params every read needs. */
export function describeSource(key, caller) {
  const { def, columns } = open(key, caller);
  return {
    key, name: def.name, itemsLabel: def.itemsLabel ?? def.name.toLowerCase(), required: Object.keys(def.required ?? {}),
    columns: columns.map((c) => ({
      key: c.key, label: c.label, type: c.type, ...(c.options && { options: c.options }), filterable: !c.locked && c.filterable !== false, sortable: !c.locked && c.sortable !== false,
      searchable: !c.locked && c.type === 'text', locked: c.locked,
    })),
  };
}

// ---- conditions ----
/** Ids of the referenced documents whose field matches, followed back to the field on the listed document. */
async function refFilter(chain, matching) {
  let match = matching;
  for (const step of chain.toReversed()) match = { [step.path]: { $in: (await step.model.collection.find(match, { projection: { _id: 1 } }).toArray()).map((d) => d._id) } };
  return match;
}
async function leafFilter(ctx, { col, pos, neg, values }) {
  let match;
  if (col.match) match = { $or: values.map((value) => col.match[value](ctx.now)) };
  else if (col.ref) match = await refFilter(col.ref.chain, { [col.ref.field]: pos });
  else if (col.derived) {
    const rows = await ctx.def.model.aggregate([{ $match: ctx.owned }, ...col.derived.stages, { $set: { _value: col.derived.expr } }, { $match: { _value: pos } }, { $project: { _id: 1 } }]);
    match = { _id: { $in: rows.map((r) => r._id) } };
  } else match = { [col.path]: pos };
  return neg ? { $nor: [match] } : match;
}
/** Columns on the same referenced document (a student's name and email) are looked up together. */
function searchFilter(columns, search) {
  const pos = contains(search); const own = []; const refs = new Map();
  for (const col of columns) {
    if (!col.ref) { own.push({ [col.path]: pos }); continue; }
    const id = col.ref.chain.map((step) => step.path).join('.');
    if (!refs.has(id)) refs.set(id, { chain: col.ref.chain, any: [] });
    refs.get(id).any.push({ [col.ref.field]: pos });
  }
  return Promise.all([...own, ...[...refs.values()].map(({ chain, any }) => refFilter(chain, { $or: any }))]).then(($or) => ({ $or }));
}
async function groupFilter(ctx, { match, conditions }) {
  const parts = (await Promise.all(conditions.map((c) => (c.conditions ? groupFilter(ctx, c) : leafFilter(ctx, c))))).filter(Boolean);
  return parts.length ? { [match === 'all' ? '$and' : '$or']: parts } : null;
}
const fieldsOf = (tree) => (tree ? tree.conditions.flatMap((c) => (c.conditions ? fieldsOf(c) : [c.col.key])) : []);

async function paramFilters(def, raw = {}) {
  const shape = def.query.shape;
  const known = Object.keys(shape).filter((k) => !NOT_PARAMS.includes(k));
  const given = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined && value !== null && value !== ''));
  const unknown = Object.keys(given).find((k) => !known.includes(k));
  if (unknown !== undefined) throw invalid(`There is no filter called "${unknown.slice(0, 60)}"`);
  const parsed = z.object(Object.fromEntries(known.map((k) => [k, shape[k]]))).safeParse(given);
  if (!parsed.success) throw invalid(parsed.error.issues[0].message);
  for (const [name, { words, model }] of Object.entries(def.required ?? {})) {
    if (!parsed.data[name]) throw invalid(`Choose ${words} first`);
    if (model && !(await model.exists({ _id: parsed.data[name] }))) throw notFound(words.replace(/^an? (.)/, (_, c) => c.toUpperCase()));
  }
  if (def.rows) return { values: parsed.data };
  const { from, to, ...values } = parsed.data;
  for (const name of def.ignore ?? []) delete values[name];
  const filters = [];
  if (from || to) filters.push({ [def.dateField ?? 'createdAt']: dateRange(from, to) });
  const grouped = Object.entries(def.together ?? {});
  for (const [name, members] of grouped) if (members.some((m) => values[m])) filters.push(await def.params[name](values));
  const single = Object.entries(values).filter(([k, value]) => value !== undefined && !grouped.some(([, members]) => members.includes(k)));
  for (const [name, value] of single) filters.push(await def.params[name](value));
  return { filters, asked: single.map(([k]) => k) };
}

// ---- rows kept in memory ----
const valueOf = (col, doc) => plain(col.value ? col.value(doc) : read(doc, col.path));
const treeMatches = (doc, { match, conditions }) => {
  if (!conditions.length) return true;
  const test = (c) => (c.conditions ? treeMatches(doc, c) : matches(valueOf(c.col, doc), c.pos) !== c.neg);
  return match === 'all' ? conditions.every(test) : conditions.some(test);
};
async function memoryRows(def, caller, { q, tree, sorts, searched, values }) {
  const range = def.dateField && dateRange(values.from, values.to);
  const ids = q.ids?.length ? new Set(q.ids.map((id) => id.toLowerCase())) : null;
  const found = (await def.rows(caller, values)).filter((doc) => (!ids || ids.has(String(doc._id))) && (!range || matches(doc[def.dateField] ?? null, range))
    && (!q.search || searched.some((c) => matches(valueOf(c, doc), contains(q.search)))) && (!tree || treeMatches(doc, tree)));
  if (!sorts.length) return found;
  return found.map((doc) => ({ doc, keys: sorts.map(({ col }) => valueOf(col, doc)), tie: String(doc._id) })).sort((a, b) => {
    for (let i = 0; i < sorts.length; i += 1) { const by = compare(a.keys[i], b.keys[i]); if (by) return by * sorts[i].dir; }
    return a.tie < b.tie ? -1 : 1;
  }).map((x) => x.doc);
}

/** Everything the caller typed is ANDed with the ownership scope, so no filter can widen it. */
async function plan(key, caller, input = {}) {
  const { def, scope, columns, column } = open(key, caller);
  const parsed = inputShape.safeParse(input ?? {});
  if (!parsed.success) throw invalid(parsed.error.issues[0].message);
  const q = parsed.data;
  const tree = parseFilter(q.filter, column);
  const sorts = parseSort(q.sort, column);
  const searched = q.searchField ? [column(q.searchField)] : columns.filter((c) => c.search && !c.locked);
  if (q.searchField && searched[0].type !== 'text') throw invalid(`"${searched[0].label}" cannot be searched`);
  const params = await paramFilters(def, q.params);
  if (def.rows) return { def, caller, columns, column, q, sorts, rows: await memoryRows(def, caller, { q, tree, sorts, searched, values: params.values }) };
  await def.prepare?.(caller);

  const owned = { $and: [scope, def.base ?? {}, ...params.filters] };
  const ctx = { def, owned, now: new Date() };
  const parts = [scope, def.base, def.hidden?.({ asked: new Set([...params.asked, ...fieldsOf(tree)]) }), ...params.filters];
  if (q.ids?.length) parts.push({ _id: { $in: q.ids.map((id) => new mongoose.Types.ObjectId(id)) } });
  if (q.search) parts.push(await searchFilter(searched, q.search));
  if (tree) parts.push(await groupFilter(ctx, tree));
  const used = parts.filter((p) => p && Object.keys(p).length);
  return { def, caller, columns, column, q, sorts, filter: used.length ? { $and: used } : {} };
}

// ---- order ----
const isWorkedOut = ({ col }) => col.ref || col.derived || col.sortExpr;
const keysOnly = (sorts) => ({ $project: Object.fromEntries(sorts.map((_, i) => [`_s${i}`, 1])) });

/** Stages that give every matching row its sort keys (for a reference: its id), and nothing else. */
function keyStages(sorts) {
  const project = { _id: 1 }; const stages = [];
  sorts.forEach(({ col }, i) => {
    const path = col.ref ? col.ref.chain[0].path : col.path;
    for (const field of col.uses ?? (col.derived ? [] : [path])) project[field] = 1;
    stages.push(...(col.derived?.stages ?? []), { $set: { [`_s${i}`]: col.derived?.expr ?? col.sortExpr ?? `$${path}` } });
  });
  return [{ $project: project }, ...stages, keysOnly(sorts)];
}
const collator = new Intl.Collator('en', { sensitivity: 'accent' }); // the same order as COLLATION
function compare(a, b) {
  if (a === null || b === null) return (a === null ? 0 : 1) - (b === null ? 0 : 1);
  if (typeof a === 'string' && typeof b === 'string') return collator.compare(a, b);
  return a < b ? -1 : a > b ? 1 : 0;
}
/** id of the referenced document -> the value to sort by, following the chain one collection at a time. */
async function refValues({ chain, field }, ids) {
  const [step, ...rest] = chain;
  const next = rest.length ? rest[0].path : field;
  const unique = [...new Map(ids.filter(Boolean).map((id) => [String(id), id])).values()];
  const docs = await step.model.collection.find({ _id: { $in: unique } }, { projection: { [next]: 1 } }).toArray();
  const inner = rest.length ? await refValues({ chain: rest, field }, docs.map((d) => d[next])) : null;
  return new Map(docs.map((d) => [String(d._id), (inner ? inner.get(String(d[next])) : d[next]) ?? null]));
}
/*
 * Sorting by a field of a referenced document. A $lookup reads one document per row (about 10 s for 50,000 rows), so the rows' ids
 * and references are read once, each referenced document once, and the order is worked out here.
 */
async function orderByRefs({ def, filter, sorts }) {
  const rows = await def.model.aggregate([{ $match: filter }, ...keyStages(sorts), { $limit: MAX_REF_SORT + 1 }]).allowDiskUse(true);
  if (rows.length > MAX_REF_SORT) throw invalid(`This list is too long to sort by "${sorts.find(({ col }) => col.ref).col.label}". Filter it first.`);
  await Promise.all(sorts.map(async ({ col }, i) => {
    const key = `_s${i}`;
    if (!col.ref) { for (const row of rows) row[key] ??= null; return; }
    const values = await refValues(col.ref, rows.map((r) => r[key]));
    for (const row of rows) row[key] = values.get(String(row[key])) ?? null;
  }));
  // Equal values share a rank, so the big sort compares numbers instead of text.
  sorts.forEach((_, i) => {
    const key = `_s${i}`; let rank = 0;
    const distinct = [...new Set(rows.map((r) => r[key]))].sort(compare);
    const ranks = new Map(distinct.map((value, n) => { if (n && compare(distinct[n - 1], value)) rank += 1; return [value, rank]; }));
    for (const row of rows) row[key] = ranks.get(row[key]);
  });
  for (const row of rows) row._tie = String(row._id);
  return rows.sort((a, b) => {
    for (let i = 0; i < sorts.length; i += 1) { const by = a[`_s${i}`] - b[`_s${i}`]; if (by) return by * sorts[i].dir; }
    return a._tie < b._tie ? -1 : 1;
  });
}

/** Every order ends on _id: rows with equal values otherwise repeat or go missing between pages. */
function find({ def, filter, sorts }, populate) {
  const order = sorts.length ? Object.fromEntries(sorts.map(({ col, dir }) => [col.path, dir])) : (def.sort ?? { createdAt: -1 });
  const query = def.model.find(filter).sort({ ...order, _id: 1 }).allowDiskUse(true).lean();
  if (def.select) query.select(def.select);
  if (populate) query.populate(populate);
  if (sorts.some(({ col }) => col.type === 'text')) query.collation(COLLATION);
  return query;
}
/** The ids in order, for sorts that a plain find cannot do. */
async function orderedIds(p, { skip = 0, limit = Infinity } = {}) {
  if (p.sorts.some(({ col }) => col.ref)) return (await orderByRefs(p)).slice(skip, skip + limit);
  const aggregate = p.def.model.aggregate([
    { $match: p.filter }, ...keyStages(p.sorts), { $sort: { ...Object.fromEntries(p.sorts.map(({ dir }, i) => [`_s${i}`, dir])), _id: 1 } },
    ...(skip ? [{ $skip: skip }] : []), ...(limit < Infinity ? [{ $limit: limit }] : []), { $project: { _id: 1 } },
  ]).allowDiskUse(true);
  return p.sorts.some(({ col }) => col.type === 'text') ? aggregate.collation(COLLATION) : aggregate;
}
async function loadInOrder(def, rows, populate) {
  const query = def.model.find({ _id: { $in: rows.map((r) => r._id) } }).lean();
  if (def.select) query.select(def.select);
  if (populate) query.populate(populate);
  const docs = new Map((await query).map((d) => [String(d._id), d]));
  return rows.map((r) => docs.get(String(r._id))).filter(Boolean);
}
const finish = async ({ def, caller }, docs) => (def.decorate && docs.length ? def.decorate(docs, caller) : docs);
const countOf = async (p) => (p.rows ? p.rows.length : p.def.model.countDocuments(p.filter));

async function fetchPage(p, range = {}) {
  if (p.rows) return p.rows.slice(range.skip ?? 0, (range.skip ?? 0) + (range.limit ?? Infinity));
  if (p.sorts.some(isWorkedOut)) return finish(p, await loadInOrder(p.def, await orderedIds(p, range), p.def.populate));
  const query = find(p, p.def.populate);
  if (range.skip) query.skip(range.skip);
  if (range.limit) query.limit(range.limit);
  return finish(p, await query);
}
async function* batches(p, populate) {
  if (p.rows) { yield* p.rows; return; }
  if (p.sorts.some(isWorkedOut)) {
    const ids = await orderedIds(p);
    for (let i = 0; i < ids.length; i += BATCH) yield* await finish(p, await loadInOrder(p.def, ids.slice(i, i + BATCH), populate));
    return;
  }
  const cursor = find(p, populate).cursor({ batchSize: BATCH });
  let rows = [];
  try {
    for await (const row of cursor) {
      rows.push(row);
      if (rows.length === BATCH) { yield* await finish(p, rows); rows = []; }
    }
    yield* await finish(p, rows);
  } finally { await cursor.close(); }
}

// ---- reading ----
/** One page of the documents a list endpoint returns, plus the total. `ids`, when not empty, keeps only those rows. */
export async function querySource(key, caller, input) {
  const p = await plan(key, caller, input);
  const { page = 1, limit = 20 } = p.q;
  const [items, total] = await Promise.all([fetchPage(p, { skip: (page - 1) * limit, limit }), countOf(p)]);
  return { items, total, page, limit };
}
/** For the few endpoints that return their whole (short) list unless a page is asked for. */
export async function queryAll(key, caller, input) {
  const items = await fetchPage(await plan(key, caller, input));
  return { items, total: items.length, page: 1, limit: Math.max(1, items.length) };
}
export async function countRows(key, caller, input) {
  return countOf(await plan(key, caller, input));
}
/** The compiled MongoDB filter, for callers that need real documents instead of rows. */
export const sourceFilter = async (key, caller, input) => (await plan(key, caller, input)).filter;
/** The first `max` matching documents in order, for the older one-file exports. */
export const sourceFirst = async (key, caller, input, max) => fetchPage(await plan(key, caller, input), { limit: max });

const read = (value, path) => path.split('.').reduce((v, part) => (Array.isArray(v) ? v.map((x) => x?.[part]) : v?.[part]), value);
const plain = (value) => {
  if (value === undefined || value === null) return null;
  return Array.isArray(value) ? value.join(', ') : value;
};
/** Loads only the referenced fields the chosen columns need, one entry per reference. */
function populateFor(columns) {
  const tree = {};
  for (const { ref } of columns.filter((c) => c.ref)) {
    let level = tree;
    ref.chain.forEach((step, i) => {
      const node = level[step.path] ??= { fields: new Set(), next: {} };
      if (i === ref.chain.length - 1) node.fields.add(ref.field); else node.fields.add(ref.chain[i + 1].path);
      level = node.next;
    });
  }
  const build = (level) => Object.entries(level).map(([path, { fields, next }]) => ({ path, select: [...fields].join(' '), ...(Object.keys(next).length && { populate: build(next) }) }));
  return build(tree);
}
/** Streams every matching row as { columnKey: raw value }. The order is total, so two runs over the same data are identical. */
export async function* exportRows(key, caller, input = {}) {
  const p = await plan(key, caller, input);
  if (input.columns !== undefined && (!Array.isArray(input.columns) || !input.columns.length)) throw invalid('Choose at least one column');
  const chosen = input.columns ? [...new Set(input.columns)].map((k) => p.column(k)) : p.columns.filter((c) => !c.locked);
  for await (const doc of batches(p, populateFor(chosen))) {
    yield Object.fromEntries(chosen.map((c) => [c.key, valueOf(c, doc)]));
  }
}
