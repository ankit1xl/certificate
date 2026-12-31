// featureos:export-anywhere@1.0.1
import { PassThrough } from 'node:stream';
import ExcelJS from 'exceljs';
import AppError from '../../../utils/AppError.js';
import { currencyAt, splitByGroup, withCurrencies } from '../table.js';
import { alignRight, isNumeric, numberOf, textOf, uniqueNames, wall, xmlSafe } from '../values.js';
import { fixZipDates } from '../zipFile.js';

const MIN = 8; const MAX = 60; const CELL_LIMIT = 32_767;
const DAY = { iso: 'yyyy-mm-dd', dmy: 'dd/mm/yyyy', mdy: 'mm/dd/yyyy' };
const MONEY = { INR: '[$₹-4009]#,##0.00', USD: '[$$-409]#,##0.00', EUR: '[$€-2] #,##0.00', GBP: '[$£-809]#,##0.00' };
const moneyFormat = (code) => MONEY[code] ?? `"${code.replace(/"/g, '')}" #,##0.00`;
const EPOCH = new Date(0);

const sheetNames = (names) => uniqueNames(names.map((n) => xmlSafe(n).replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).replace(/^'+|'+$/g, '').trim() || 'Data'))
  .map((n) => (n.length > 31 ? n.replace(/^(.*)( \(\d+\))$/, (_, base, suffix) => base.slice(0, 31 - suffix.length) + suffix) : n));

function cellOf(value, column, dateFormat, currency) {
  if (value === null) return { value: null, width: 0 };
  if (value instanceof Date) {
    const numFmt = column.type === 'date' ? DAY[dateFormat] : `${DAY[dateFormat]} hh:mm:ss`;
    // Excel has no time zones, so the cell holds the local wall clock.
    const local = wall(value);
    if (column.type === 'date') local.setUTCHours(0, 0, 0, 0);
    return { value: local, numFmt, width: numFmt.length };
  }
  if (typeof value === 'boolean') return { value, width: 5 };
  if (typeof value === 'number') {
    const n = numberOf(value, column.type);
    if (column.type === 'money') return { value: n, numFmt: moneyFormat(currency), width: n.toLocaleString('en', { minimumFractionDigits: 2 }).length + 1 };
    if (column.type === 'percent') return { value: n, numFmt: Number.isInteger(value) ? '0%' : '0.0#%', width: String(value).length + 1 };
    return { value: n, width: String(n).length };
  }
  const text = xmlSafe(textOf(value, column));
  if (text.length > CELL_LIMIT) throw new AppError(422, `"${column.label}" holds a value longer than an Excel cell allows. Choose CSV instead.`, { code: 'CELL_TOO_LONG' });
  return { value: text, width: Math.max(...text.split('\n').map((l) => [...l].length)) };
}

function writeSheet(book, name, table, dateFormat) {
  const { columns, rows } = table;
  const cells = rows.map((r, i) => r.map((v, c) => cellOf(v, columns[c], dateFormat, columns[c].type === 'money' ? currencyAt(table, i) : null)));
  // The filter button covers part of the header, so the header asks for a little more room.
  const widths = columns.map((c, i) => Math.min(MAX, Math.max(MIN, [...c.label].length + 4, cells.reduce((w, r) => Math.max(w, r[i].width), 0) + 2)));
  const sheet = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }], autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } } });
  sheet.columns = widths.map((width) => ({ width }));
  const head = sheet.getRow(1);
  columns.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = xmlSafe(c.label); cell.font = { bold: true };
    cell.alignment = { horizontal: alignRight(c.type) ? 'right' : 'left' };
  });
  head.commit();
  cells.forEach((row, r) => {
    const line = sheet.getRow(r + 2);
    row.forEach(({ value, numFmt, width }, i) => {
      if (value === null) return;
      const cell = line.getCell(i + 1);
      cell.value = value;
      if (numFmt) cell.numFmt = numFmt;
      if (isNumeric(columns[i].type) || value instanceof Date) cell.alignment = { horizontal: 'right', vertical: 'top' };
      else if (typeof value === 'string' && (width > MAX - 2 || value.includes('\n'))) cell.alignment = { wrapText: true, vertical: 'top' };
    });
    line.commit();
  });
  sheet.commit();
}

function writeInfo(book, name, info) {
  const sheet = book.addWorksheet(name);
  sheet.columns = [{ width: Math.max(MIN, ...info.map(([k]) => k.length + 2)) }, { width: MAX }];
  for (const [label, value] of info) {
    const row = sheet.addRow([label, xmlSafe(value)]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
    row.commit();
  }
  sheet.commit();
}

export default async function buildXlsx(data) {
  const { options, info, multi, generatedAt, by } = data;
  let tables = withCurrencies(data.tables);
  if (options.sheetPerGroup && !multi && data.groupBy) tables = splitByGroup(tables[0], data.groupBy);
  const names = sheetNames([...(options.cover ? ['Export info'] : []), ...tables.map((t) => t.name)]);
  const stream = new PassThrough();
  const chunks = [];
  const done = new Promise((resolve, reject) => { stream.on('data', (c) => chunks.push(c)); stream.on('end', resolve); stream.on('error', reject); });
  const created = options.cover ? generatedAt : EPOCH;
  const book = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true, useSharedStrings: true, created, modified: created, creator: options.cover ? by : 'Export', lastModifiedBy: options.cover ? by : 'Export' });
  if (options.cover) writeInfo(book, names.shift(), info);
  tables.forEach((t, i) => writeSheet(book, names[i], t, options.dateFormat));
  await book.commit();
  await done;
  return fixZipDates(Buffer.concat(chunks));
}
