// featureos:global-header@1.0.0
import SearchDocument from '../../models/SearchDocument.js';
import Enrollment from '../../models/Enrollment.js';
import { can } from '../../middleware/roleMiddleware.js';
import { escapeRegex } from '../../utils/query.js';
import { normalize } from './normalize.js';
import { provider, providers } from './providers.js';

export const PAGE_SIZE = 8;
const audienceOf = (caller) => (caller.partner ? 'partner' : caller.student ? 'student' : 'staff');

function visibleProviders(caller) {
  const audience = audienceOf(caller);
  return providers().filter((p) => p.links[audience] && (audience !== 'staff' || can(caller.user, p.permission)));
}
/** The Jump to chips. */
export const modulesFor = (caller) => [...new Map(visibleProviders(caller).map((p) => [p.module, { module: p.module, label: p.label, icon: p.icon }])).values()];

/** What this caller may see, as a database condition, so other people's rows never leave the database. */
async function accessFor(caller) {
  const audience = audienceOf(caller);
  const visible = visibleProviders(caller);
  const keys = visible.map((p) => p.key);
  if (audience === 'staff') return { audience, visible, where: { source: { $in: keys } } };
  if (audience === 'partner') return { audience, visible, where: { source: { $in: keys }, partners: caller.partner._id } };
  const enrolled = new Map((await Enrollment.find({ student: caller.student._id, status: { $in: ['active', 'completed'] } }).select('course').lean()).map((e) => [String(e.course), e._id]));
  const courses = [...enrolled.keys()].map((id) => SearchDocument.schema.path('recordId').cast(id));
  return {
    audience, visible, enrolled,
    where: { $or: [{ source: { $in: ['certificates', 'results'] }, students: caller.student._id }, { source: { $in: ['courses', 'exams'] }, courses: { $in: courses } }] },
  };
}

const wordsOf = (q) => [...new Set(q.split(' '))];
/** Finds candidates with plain regexes, which MongoDB evaluates faster than the score below. */
function textMatch(q) {
  const inText = (s) => [{ titleNorm: { $regex: escapeRegex(s) } }, { subNorm: { $regex: escapeRegex(s) } }];
  const words = wordsOf(q);
  return { $or: [{ refNorms: { $regex: `^${escapeRegex(q)}` } }, ...inText(q), ...(words.length > 1 ? [{ $and: words.map((w) => ({ $or: inText(w) })) }] : [])] };
}
/** The fixed order: exact 1000, starts with 500, in title 200, in subtitle 100, every word 80. */
function scoreOf(q) {
  const value = { $literal: q };
  const at = (field) => ({ $indexOfCP: [field, value] });
  return {
    $switch: {
      branches: [
        { case: { $or: [{ $eq: ['$titleNorm', value] }, { $in: [value, '$refNorms'] }] }, then: 1000 },
        { case: { $or: [{ $eq: [at('$titleNorm'), 0] }, { $anyElementTrue: [{ $map: { input: '$refNorms', in: { $eq: [at('$$this'), 0] } } }] }] }, then: 500 },
        { case: { $gt: [at('$titleNorm'), 0] }, then: 200 },
        { case: { $gte: [at('$subNorm'), 0] }, then: 100 },
      ],
      default: 80, // textMatch let it through, so every word is there
    },
  };
}
/** Partners and students are not shown the internal status of shared records, such as a draft course. */
function statusFor({ audience, visible }) {
  if (audience === 'staff') return '$status';
  return { $cond: [{ $in: ['$source', visible.filter((p) => p.ownStatus).map((p) => p.key)] }, '$status', ''] };
}
const FIELDS = { source: 1, recordId: 1, module: 1, type: 1, refId: 1, title: 1, sub: 1, date: 1, parent: 1 };
const matched = (access, q, extra = {}) => [
  { $match: { $and: [access.where, textMatch(q), extra] } },
  { $project: { ...FIELDS, status: statusFor(access), score: scoreOf(q) } },
];
const toItem = ({ audience, enrolled }) => (d) => {
  const p = provider(d.source);
  return {
    id: d.refId || String(d.recordId), module: d.module, type: d.type, title: d.title, sub: d.sub, status: d.status, tone: p.statuses[d.status] ?? 'neutral',
    date: d.date, href: p.links[audience](d, enrolled), score: d.score,
  };
};
const RELEVANCE = { score: -1, date: -1, _id: -1 };

export async function searchPalette(caller, { q, module, perGroup }) {
  const access = await accessFor(caller);
  const text = normalize(q);
  const groups = await SearchDocument.aggregate([
    ...matched(access, text, module ? { module } : {}),
    { $group: { _id: '$module', total: { $sum: 1 }, items: { $topN: { n: perGroup, sortBy: RELEVANCE, output: '$$ROOT' } } } },
  ]);
  const best = (g) => g.items[0];
  groups.sort((a, b) => best(b).score - best(a).score || best(b).date - best(a).date);
  return {
    groups: groups.map((g) => ({ module: g._id, total: g.total, items: g.items.map(toItem(access)) })),
    total: groups.reduce((sum, g) => sum + g.total, 0),
  };
}

const FACETS = ['module', 'type', 'status'];
const DAY = 86_400_000;
function dateFilter({ date, from, to }) {
  if (!date) return {};
  if (date === 'custom') return { date: { $gte: new Date(`${from}T00:00:00.000+05:30`), $lte: new Date(`${to}T23:59:59.999+05:30`) } };
  return { date: { $gte: new Date(Date.now() - Number(date) * DAY) } };
}
/** Old links may name values that no longer exist. Those are dropped instead of returning nothing. */
async function knownValues(access, selected) {
  const result = { module: selected.module.filter((m) => access.visible.some((p) => p.module === m)), type: [], status: [] };
  if (!selected.type.length && !selected.status.length) return result;
  const rows = await SearchDocument.aggregate([{ $match: access.where }, { $group: { _id: { type: '$type', status: statusFor(access) } } }]);
  for (const key of ['type', 'status']) result[key] = selected[key].filter((v) => rows.some((r) => r._id[key] === v));
  return result;
}
/**
 * Whether a staff member's role leaves out some modules. It depends on the role only, never on the search: a count
 * of hidden matches, or even a yes or no, would let someone guess a hidden name one letter at a time.
 */
const isLimited = ({ audience, visible }) => audience === 'staff' && providers().some((p) => !visible.includes(p));

export async function searchAll(caller, { q, sort, page, date, from, to, ...values }) {
  const text = normalize(q);
  const empty = { items: [], total: 0, page, pageSize: PAGE_SIZE, facets: { module: [], type: [], status: [] }, limited: false };
  if (!text) return empty;
  const access = await accessFor(caller);
  const selected = await knownValues(access, values);
  const active = Object.fromEntries(FACETS.filter((f) => selected[f].length).map((f) => [f, { $in: selected[f] }]));
  const byDate = sort === 'oldest' ? { date: 1, _id: 1 } : { date: -1, _id: -1 };
  // One pass over the matches gives both the page and every count, so they always agree.
  const [found] = await SearchDocument.aggregate([
    ...matched(access, text, dateFilter({ date, from, to })),
    { $facet: {
      items: [{ $match: active }, { $sort: sort === 'relevance' ? RELEVANCE : byDate }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }],
      counts: [{ $group: { _id: { module: '$module', type: '$type', status: '$status' }, count: { $sum: 1 } } }],
    } },
  ]);
  const fits = (row, except) => FACETS.every((f) => f === except || !selected[f].length || selected[f].includes(row._id[f]));
  const facet = (name) => {
    const counts = new Map(selected[name].map((v) => [v, 0])); // a ticked value stays listed, even at 0
    for (const row of found.counts) if (row._id[name] && fits(row, name)) counts.set(row._id[name], (counts.get(row._id[name]) ?? 0) + row.count);
    return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  };
  return {
    ...empty, items: found.items.map(toItem(access)), total: found.counts.filter((r) => fits(r)).reduce((sum, r) => sum + r.count, 0),
    facets: Object.fromEntries(FACETS.map((f) => [f, facet(f)])), limited: isLimited(access),
  };
}
