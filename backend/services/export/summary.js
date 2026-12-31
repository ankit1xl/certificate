// featureos:export-anywhere@1.0.1
import fs from 'node:fs';
import Course from '../../models/Course.js';
import Exam from '../../models/Exam.js';
import Partner from '../../models/Partner.js';
import Student from '../../models/Student.js';
import User from '../../models/User.js';
import { ADMIN_ROLES } from '../../utils/constants.js';
import { dateText, enumLabel, ZONE } from './values.js';

const { version } = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const WORDS = {
  contains: 'contains', not_contains: 'does not contain', equals: 'is', not_equals: 'is not', starts_with: 'starts with', ends_with: 'ends with', empty: 'is empty', not_empty: 'is not empty',
  eq: 'is', ne: 'is not', gt: 'is more than', gte: 'is at least', lt: 'is less than', lte: 'is at most', between: 'is between', on: 'is on', before: 'is before', after: 'is after', last_days: 'is in the last',
  in: 'is', not_in: 'is not', is: 'is',
};
const SCOPES = { filtered: 'Current filter', all: 'All records', selected: 'Selected rows' };
const human = (key) => { const s = key.replace(/([A-Z])/g, ' $1').toLowerCase(); return s[0].toUpperCase() + s.slice(1); };

const NAMES = { course: [Course, 'title'], partner: [Partner, 'organizationName'], student: [Student, 'name'], exam: [Exam, 'title'], assignedTo: [User, 'name'], actor: [User, 'name'] };
/** Staff see the name behind an id. Anyone else sees the id they sent, so this cannot be used to look names up. */
async function nameOf(key, value, user) {
  if (!NAMES[key] || !ADMIN_ROLES.includes(user.role) || !/^[a-f\d]{24}$/i.test(value)) return String(value);
  const [model, field] = NAMES[key];
  return (await model.findById(value).select(field).lean())?.[field] ?? String(value);
}
function condition(node, columns) {
  if (node.conditions) return node.conditions.length > 1 ? `(${group(node, columns)})` : group(node, columns);
  const column = columns.find((c) => c.key === node.field);
  const show = (v) => (typeof v === 'boolean' || column.type === 'boolean' ? (String(v) === 'true' ? 'yes' : 'no') : `"${enumLabel(column, v)}"`);
  let value = '';
  if (node.op === 'between') value = ` ${node.value.map(show).join(' and ')}`;
  else if (node.op === 'last_days') value = ` ${node.value} days`;
  else if (!['empty', 'not_empty'].includes(node.op)) value = ` ${[node.value].flat().map(show).join(' or ')}`;
  return `${column.label} ${WORDS[node.op] ?? node.op}${value}`;
}
const group = ({ match, conditions }, columns) => conditions.map((c) => condition(c, columns)).join(match === 'any' ? ' or ' : ' and ');

/** Everything needed to tell later what this file is: [[label, value]]. Runs after the query, so the filter is known to be valid. */
export async function describeExport({ source, request, chosen, rows, user, organization, at }) {
  const { scope, query: { search, searchField, filter, sort, params = {} }, ids } = request;
  const { from, to, ...rest } = params;
  const label = (key) => source.columns.find((c) => c.key === key)?.label ?? human(key);
  const filters = [];
  if (search) filters.push(`${searchField ? label(searchField) : 'Search'} contains "${search}"`);
  for (const [key, value] of Object.entries(rest)) {
    if (value === undefined || value === null || value === '') continue;
    const column = source.columns.find((c) => c.key === key);
    filters.push(`${label(key)} is "${column?.options ? enumLabel(column, value) : await nameOf(key, value, user)}"`);
  }
  const tree = typeof filter === 'string' && filter ? JSON.parse(filter) : filter;
  if (tree?.conditions?.length) filters.push(group(tree, source.columns));
  if (scope === 'selected') filters.push(`${ids.length} chosen ${ids.length === 1 ? 'row' : 'rows'}`);
  const order = (sort ?? '').split(',').filter(Boolean).map((s) => { const [key, dir] = s.trim().split(':'); return `${label(key)} (${dir === 'desc' ? 'descending' : 'ascending'})`; });
  return [
    ['Source', source.name], ['Scope', SCOPES[scope]], ['Filters', filters.join('; ') || 'None'],
    ['Date range', from || to ? `${from ?? 'Beginning'} to ${to ?? 'today'}` : 'All dates'], ['Sort', order.join(', ') || 'Default order'],
    ['Rows', String(rows)], [source.itemsLabel === 'Panels' ? 'Panels' : 'Columns', chosen.map((c) => c.label).join(', ')],
    ['Exported by', `${user.name} (${user.email})`], ['Exported at', `${dateText(at, 'datetime', 'iso')} ${ZONE.offset} (${ZONE.name})`], ['Application', `${organization}, version ${version}`],
  ];
}
