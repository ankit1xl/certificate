// featureos:export-anywhere@1.0.1
import Setting from '../../models/Setting.js';
import AppError from '../../utils/AppError.js';
import { ROLES } from '../../utils/constants.js';
import { countRows, describeSource, exportRows } from '../tables/index.js';
import { describeExport } from './summary.js';
import { prepare } from './table.js';
import { dayText, plain } from './values.js';
import { describeVirtual, isVirtual, loadVirtual } from './virtual.js';

/** Rows one person may take in one file. Above it the export is refused, never cut short. */
export const MAX_ROWS = { [ROLES.SUPER_ADMIN]: 200_000, [ROLES.ADMIN]: 100_000, [ROLES.PARTNER]: 50_000, [ROLES.STUDENT]: 10_000 };
const refuse = (status, message, code, details) => { throw new AppError(status, message, { code, details }); };

/** The column an Excel file can be split by: the status, or the first column with a fixed list of values. */
const groupColumn = (columns) => (columns.find((c) => c.key === 'status' && c.type === 'enum') ?? columns.find((c) => c.type === 'enum'));

export async function describe(key, caller) {
  const source = isVirtual(key) ? await describeVirtual(key, caller) : describeSource(key, caller);
  const by = groupColumn(source.columns.filter((c) => !c.locked));
  return { ...source, maxRows: MAX_ROWS[caller.user.role], groupBy: isVirtual(key) || !by ? null : { key: by.key, label: by.label } };
}
/** The whole request is checked again here, whatever the dialog allowed. */
export async function authorize(request, caller) {
  const source = await describe(request.source, caller);
  const chosen = [...new Set(request.columns)].map((key) => {
    const column = source.columns.find((c) => c.key === key) ?? refuse(422, `"${key.slice(0, 60)}" is not part of ${source.name}`, 'UNKNOWN_COLUMN');
    if (column.locked) refuse(403, `Your role cannot export "${column.label}"`, 'LOCKED_COLUMN');
    return column;
  });
  if (request.scope === 'selected' && isVirtual(source.key)) refuse(422, `${source.name} has no rows to select`, 'SCOPE');
  if (request.scope === 'selected' && !request.ids.length) refuse(422, 'Select at least one row to export', 'NO_ROWS');
  return { source, chosen };
}
/**
 * What the scope means for the query. A selection keeps the params, so an id from another parent matches nothing.
 * Everything keeps only the params the source cannot do without, such as the exam its questions belong to.
 */
function queryFor({ scope, query }, required = []) {
  if (scope === 'filtered') return query;
  const params = query.params ?? {};
  return { sort: query.sort, params: scope === 'selected' ? params : Object.fromEntries(required.filter((k) => k in params).map((k) => [k, params[k]])) };
}
/** Empty ids would mean "no restriction", so they are only ever sent for a selection. */
const inputFor = (request, source) => ({ ...queryFor(request, source.required), ...(request.scope === 'selected' && { ids: request.ids }) });
const effective = (request, source) => ({ ...request, query: queryFor(request, source.required) });

export async function count(request, caller) {
  const { source } = await authorize(request, caller);
  if (!isVirtual(request.source)) return countRows(request.source, caller, inputFor(request, source));
  const { tables } = await loadVirtual(request.source, caller, { columns: request.columns, params: effective(request, source).query.params ?? {} });
  return tables.reduce((sum, t) => sum + t.rows.length, 0);
}

/** Lists come out of the table engine joined into one text; known options are taken apart again. */
function cell(value, column) {
  const v = plain(value, column.type);
  if (column.type !== 'enum' || typeof v !== 'string' || !v.includes(', ')) return v;
  const parts = v.split(', '); const known = new Set(column.options?.map((x) => x.value));
  return !known.has(v) && parts.every((p) => known.has(p)) ? parts : v;
}
const toRow = (columns) => (row) => columns.map((c) => cell(row[c.key], c));

/** Reads the data and everything said about it. `cap` keeps only the first rows, for a preview; the count still covers all of them. */
export async function load(request, caller, { cap = Infinity, at = new Date() } = {}) {
  const { source, chosen } = await authorize(request, caller);
  const { user } = caller;
  const max = source.maxRows;
  const input = inputFor(request, source);
  let tables; let multi = false; let total;
  if (isVirtual(source.key)) {
    const loaded = await loadVirtual(source.key, caller, { columns: chosen.map((c) => c.key), params: input.params ?? {} });
    ({ multi } = loaded);
    total = loaded.tables.reduce((sum, t) => sum + t.rows.length, 0);
    tables = loaded.tables.map((t) => ({ ...t, rows: t.rows.slice(0, cap).map(toRow(t.columns)) }));
  } else {
    total = await countRows(source.key, caller, input);
    if (request.scope === 'selected' && !total) refuse(422, 'The selected rows are no longer available', 'NO_ROWS');
    const tooMany = (n) => refuse(422, `This export has ${n.toLocaleString('en-IN')} rows and your limit is ${max.toLocaleString('en-IN')}. Narrow the filter and try again.`, 'ROW_LIMIT', { rows: n, maxRows: max });
    if (total > max) tooMany(total);
    const rows = []; const convert = toRow(chosen);
    for await (const row of exportRows(source.key, caller, { ...input, columns: chosen.map((c) => c.key) })) {
      rows.push(convert(row));
      if (rows.length >= cap) break;
      if (rows.length > max) tooMany(rows.length);
    }
    if (cap === Infinity || total < rows.length) total = rows.length; // rows can be added between counting and reading
    tables = [{ key: source.key, name: source.name, columns: chosen.map(({ key, label, type, options }) => ({ key, label, type, options })), rows }];
  }
  const { organizationName } = await Setting.current();
  const info = await describeExport({ source, request: effective(request, source), chosen, rows: total, user, organization: organizationName, at });
  const shown = tables.reduce((sum, t) => sum + t.rows.length, 0);
  return {
    total, shown, chosen, source,
    // Plain data only: this object also travels to another thread.
    data: {
      stem: `${source.key}-${dayText(at)}${request.scope === 'selected' ? '-selection' : ''}`, slug: source.key, name: source.name, format: request.format, options: request.options,
      multi, groupBy: chosen.some((c) => c.key === source.groupBy?.key) ? source.groupBy.key : groupColumn(chosen)?.key ?? null, tables: prepare(tables), info, by: user.name, generatedAt: at,
    },
  };
}
