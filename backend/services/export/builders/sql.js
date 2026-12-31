// featureos:export-anywhere@1.0.1
import { withCurrencies } from '../table.js';
import { dayText, isoWithOffset, major, numberOf, textOf, uniqueNames } from '../values.js';

// PostgreSQL: double-quoted names, doubled single quotes, standard types. The spec leaves the dialect open.
const BATCH = 500;
const TYPES = { money: 'NUMERIC(14,2)', percent: 'NUMERIC(12,8)', date: 'DATE', datetime: 'TIMESTAMP WITH TIME ZONE', boolean: 'BOOLEAN' };
const name = (s) => `"${s.replaceAll('"', '""')}"`;
// eslint-disable-next-line no-control-regex
const string = (s) => `'${s.replace(/\u0000/g, '').replaceAll("'", "''")}'`;

function sqlType(rows, column, i) {
  if (column.type === 'number') return rows.every((r) => r[i] === null || Number.isSafeInteger(r[i])) ? 'BIGINT' : 'DOUBLE PRECISION';
  return TYPES[column.type] ?? 'TEXT';
}
// Dates stay ISO whatever the date format: any other order would be read wrongly or refused on import.
function literal(value, column) {
  if (value === null) return 'NULL';
  if (column.type === 'any') return string(textOf(value, column, false));
  if (value instanceof Date) return `'${column.type === 'date' ? dayText(value) : isoWithOffset(value)}'`;
  if (column.type === 'money') return major(value).toFixed(2);
  if (typeof value === 'number') return String(numberOf(value, column.type));
  return typeof value === 'boolean' ? String(value).toUpperCase() : string(textOf(value, column, false));
}
function statements({ columns, rows }, table) {
  const names = uniqueNames(columns.map((c) => c.label)).map(name);
  const out = [`CREATE TABLE ${name(table)} (\n${columns.map((c, i) => `  ${names[i]} ${sqlType(rows, c, i)}`).join(',\n')}\n);`];
  for (let i = 0; i < rows.length; i += BATCH) {
    out.push(`INSERT INTO ${name(table)} (${names.join(', ')}) VALUES\n${rows.slice(i, i + BATCH).map((r) => `  (${r.map((v, c) => literal(v, columns[c])).join(', ')})`).join(',\n')};`);
  }
  return out;
}
export default function buildSql(data) {
  const { slug, info, multi, options: { cover } } = data;
  const base = slug.replaceAll('-', '_');
  const note = cover ? `${info.map(([k, v]) => `-- ${k}: ${v.replace(/\s+/g, ' ')}`).join('\n')}\n\n` : '';
  const body = withCurrencies(data.tables).flatMap((t) => statements(t, multi ? `${base}_${t.key.replace(/\W+/g, '_')}` : base));
  return Buffer.from(`${note}${body.join('\n\n')}\n`);
}
