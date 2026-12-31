// featureos:export-anywhere@1.0.1
import { DEFAULT_CURRENCY, fraction, isoWithOffset, major, textOf } from './values.js';

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);

/** A column holding nested records becomes one column per field, named with dots. */
function flatten({ columns, rows, ...rest }) {
  for (let i = 0; i < columns.length; i += 1) {
    if (!rows.some((r) => isRecord(r[i]))) continue;
    const col = columns[i];
    const fields = [...new Set(rows.flatMap((r) => (isRecord(r[i]) ? Object.keys(r[i]) : [])))];
    const nested = fields.map((f) => ({ key: `${col.key}.${f}`, label: `${col.label}.${f}`, type: 'any' }));
    return flatten({ ...rest, columns: columns.toSpliced(i, 1, ...nested), rows: rows.map((r) => r.toSpliced(i, 1, ...fields.map((f) => (isRecord(r[i]) ? r[i][f] ?? null : null)))) });
  }
  return { ...rest, columns, rows };
}
/** A bare amount needs its currency beside it. Sources that already export a currency column are left alone. */
function withCurrency(table) {
  const { columns, rows, currencies } = table;
  const at = columns.findLastIndex((c) => c.type === 'money');
  if (at < 0 || columns.some((c) => c.key === 'currency')) return table;
  return {
    ...table, columns: columns.toSpliced(at + 1, 0, { key: 'currency', label: 'Currency', type: 'text' }),
    rows: rows.map((r, i) => r.toSpliced(at + 1, 0, columns.some((c, j) => c.type === 'money' && r[j] !== null) ? currencies?.[i] ?? DEFAULT_CURRENCY : null)),
  };
}
export const currencyAt = (table, i) => {
  const at = table.columns.findIndex((c) => c.key === 'currency');
  return (at >= 0 ? table.rows[i][at] : table.currencies?.[i]) ?? DEFAULT_CURRENCY;
};
export const prepare = (tables) => tables.map((t) => flatten(t));
export const withCurrencies = (tables) => tables.map(withCurrency);

/** Formats that hold one rectangle write several panels as Panel, Item, Measure, Value, Unit. */
export function single({ tables, multi, name }) {
  if (!multi) return withCurrency(tables[0]);
  const columns = [['panel', 'Panel'], ['item', 'Item'], ['measure', 'Measure'], ['value', 'Value', 'any'], ['unit', 'Unit']].map(([key, label, type = 'text']) => ({ key, label, type }));
  const rows = tables.flatMap((t) => t.rows.flatMap((r) => t.columns.slice(1).map((c, i) => {
    const raw = r[i + 1];
    let value = raw; let unit = null;
    if (raw !== null && c.type === 'money') { value = major(raw); unit = DEFAULT_CURRENCY; }
    if (raw !== null && c.type === 'percent') { value = fraction(raw); unit = 'fraction'; }
    if (raw !== null && c.type === 'enum') value = textOf(raw, c);
    return [t.name, r[0] instanceof Date ? isoWithOffset(r[0]) : r[0] === null ? null : textOf(r[0], t.columns[0]), c.label, value, unit];
  })));
  return { key: 'panels', name, columns, rows };
}
/** One table per value of the grouping column, in the order the values first appear. */
export function splitByGroup(table, key) {
  const at = table.columns.findIndex((c) => c.key === key);
  if (at < 0) return [table];
  const groups = new Map();
  for (const row of table.rows) {
    const name = row[at] === null ? 'No value' : textOf(row[at], table.columns[at]);
    if (!groups.has(name)) groups.set(name, { ...table, name, rows: [] });
    groups.get(name).rows.push(row);
  }
  return groups.size ? [...groups.values()] : [table];
}
