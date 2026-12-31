/* featureos:scheduled-reports-module@1.0.8 */
import ExcelJS from 'exceljs';
import { C, tile as tileSvg, toPng } from './charts.js';
import { PRODUCT } from './logins.js';
import { wallClock } from './schedule.js';

const FMT = { number: '#,##0', money: '[$₹-4009]#,##0.00', amount: '#,##0.00', percent: '0%', date: 'd mmm yyyy', datetime: 'd mmm yyyy", "h:mm AM/PM', time: 'h:mm AM/PM', day: 'ddd d mmm yyyy' };
const FILL = { ok: C.greenFill, watch: C.amberFill, bad: C.redFill }; const TEXT = { ok: C.greenText, watch: C.amberText, bad: C.redText };
const argb = (hex) => ({ argb: `FF${hex.slice(1)}` });
const fill = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: argb(hex) });
const box = Object.fromEntries(['top', 'left', 'bottom', 'right'].map((s) => [s, { style: 'thin', color: { argb: 'FF000000' } }]));
const clean = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').slice(0, 32_000) : v);
const lines = (text, chars) => String(text ?? '').split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / Math.max(8, chars))), 0);
/** One object per look. ExcelJS works each style out once for every object it meets, so sharing makes long sheets several times faster. */
function looks() {
  const known = new Map();
  return (key, make) => { if (!known.has(key)) known.set(key, make()); return known.get(key); };
}
const letter = (n) => (n > 26 ? letter(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));

/** Names Excel accepts: 31 characters, none of : \ / ? * [ ], never blank, never twice. */
export function sheetName(name, used) {
  const base = clean(name).replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Sheet';
  let out = base.slice(0, 31).trim();
  for (let i = 2; used.has(out.toLowerCase()); i += 1) out = `${base.slice(0, 31 - String(i).length - 1).trim()} ${i}`;
  used.add(out.toLowerCase());
  return out;
}
function typed(value, type, tz) {
  if (value === null || value === undefined || value === '') return '—';
  if (type === 'money' || type === 'amount') return value / 100;
  return type === 'date' || type === 'datetime' ? wallClock(value, tz) : clean(value);
}

// ---- the Summary board ----
const WIDTHS = [46, 26, ...Array(6).fill(18.43), ...Array(8).fill(16)];
const px = (chars) => Math.trunc(chars * 7 + 5);
/** Excel cuts an offset at its column's edge, so a picture is anchored to the column its left side falls in. */
function anchor(x, row) {
  let col = 0; let left = x;
  while (left >= px(WIDTHS[col])) { left -= px(WIDTHS[col]); col += 1; }
  return { nativeCol: col, nativeColOff: left * 9525, nativeRow: row, nativeRowOff: 0 };
}
function put(cell, raw, { banded, align, size = 11, wrap = true } = {}) {
  const c = raw && typeof raw === 'object' && !(raw instanceof Date) ? raw : { v: raw };
  cell.value = c.rich ? { richText: c.rich.filter((r) => r.text).map((r) => ({ text: clean(r.text), font: { name: 'Calibri', size, bold: Boolean(r.bold), color: argb(r.color) } })) } : clean(c.v ?? '');
  if (c.fmt) cell.numFmt = c.fmt; else if (typeof c.v === 'number') cell.numFmt = FMT.number;
  cell.font = { name: 'Calibri', size, bold: Boolean(c.bold), color: argb(c.tone && TEXT[c.tone] ? TEXT[c.tone] : c.color ?? C.ink) };
  if (c.tone && FILL[c.tone]) cell.fill = fill(FILL[c.tone]); else if (banded) cell.fill = fill(C.card);
  cell.alignment = { horizontal: c.align ?? align ?? 'center', vertical: 'middle', wrapText: wrap };
}
function drawTable(ws, table, at) {
  const { columns } = table; const last = columns.at(-1).to; let r = at;
  const merge = (row, from, to) => { if (to > from) ws.mergeCells(row, from, row, to); };
  merge(r, 1, last); ws.getRow(r).height = 26;
  Object.assign(ws.getCell(r, 1), { value: clean(table.title), font: { name: 'Calibri', size: 14, bold: true, color: argb(C.navy) }, alignment: { horizontal: 'center', vertical: 'middle' } });
  r += 1; ws.getRow(r).height = 30;
  for (const col of columns) { const cell = ws.getCell(r, col.from); cell.value = col.label; cell.note = col.note; merge(r, col.from, col.to); for (let k = col.from; k <= col.to; k += 1) Object.assign(ws.getCell(r, k), { fill: fill(C.navy), border: box, font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { horizontal: table.left ? 'left' : 'center', vertical: 'middle', wrapText: true } }); }
  for (let c = 1; c <= last; c += 1) ws.getCell(r - 1, c).border = box;
  table.rows.forEach((row, i) => {
    r += 1; let tall = 20; const banded = i % 2 === 1; const wide = row[0]?.merge;
    const cols = wide ? [{ from: 1, to: wide }] : columns;
    cols.forEach((col, k) => {
      put(ws.getCell(r, col.from), row[k], { banded, size: table.small ? 10 : 11 }); merge(r, col.from, col.to);
      const chars = WIDTHS.slice(col.from - 1, col.to).reduce((s, w) => s + w, 0); const value = row[k]?.v ?? row[k];
      if (typeof value === 'string' && !row[k]?.fmt) tall = Math.max(tall, 5 + 15 * lines(value, chars * 0.95));
      for (let c = col.from; c <= col.to; c += 1) { const cell = ws.getCell(r, c); cell.border = box; }
    });
    ws.getRow(r).height = Math.min(400, tall);
  });
  return r + 2;
}
async function summarySheet(wb, model, used, draw) {
  const { board } = model;
  const ws = wb.addWorksheet(sheetName('Summary', used), {
    properties: { tabColor: argb(C.navy) }, views: [{ state: 'frozen', ySplit: 2, topLeftCell: 'A3', showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } },
    headerFooter: { oddFooter: `&L${`${model.product} — ${model.workspace} · ${model.name} · ${model.cadence} · ${model.period.label}`.replace(/&/g, '&&').slice(0, 200)}&RPage &P of &N` },
  });
  WIDTHS.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getRow(1).height = 34; ws.getRow(2).height = 20; for (let r = 3; r <= 42; r += 1) ws.getRow(r).height = 15;
  ws.mergeCells(1, 1, 1, board.badge ? 6 : 8); ws.mergeCells(2, 1, 2, 8);
  Object.assign(ws.getCell('A1'), { value: clean(board.title), font: { name: 'Calibri', size: 18, bold: true, color: argb(C.navy) }, alignment: { horizontal: 'left', vertical: 'middle' } });
  Object.assign(ws.getCell('A2'), { value: clean(board.line2), font: { name: 'Calibri', size: 11, color: argb(C.sub) }, alignment: { horizontal: 'left', vertical: 'middle' } });
  if (board.badge) { ws.mergeCells('G1:H1'); put(ws.getCell('G1'), { v: board.badge.text, bold: true, tone: board.badge.tone }); }

  const place = (png, x, row, width, height) => ws.addImage(wb.addImage({ buffer: png, extension: 'png' }), { tl: anchor(x, row), ext: { width, height }, editAs: 'oneCell' });
  // The boards' order is fixed: six tiles on row 4, charts on rows 11 and 27.
  const [tiles, pictures] = await Promise.all([Promise.all(board.tiles.map((t) => draw(tileSvg(t)))), Promise.all(board.pictures.map((p) => draw(p.svg)))]);
  tiles.forEach((png, i) => {
    if (png) place(png, i * 218, 3, 204, 112);
    else { const t = board.tiles[i]; [t.label, t.figure, t.line1, t.line2].forEach((v, k) => { ws.getCell(4 + k + (i > 2 ? 4 : 0), 1 + (i % 3)).value = clean(v); }); }
  });
  let r = 44;
  pictures.forEach((png, i) => { if (png) place(png, (i % 3) * 440, i < 3 ? 10 : 26, 414, 300); });
  for (const p of board.pictures.filter((_, i) => !pictures[i])) {
    const [labels, ...rows] = p.cells;
    r = drawTable(ws, { title: p.title, columns: labels.map((label, i) => ({ label, from: i + 1, to: i + 1, note: `${label}, as the picture would have shown it.` })), rows }, r);
  }
  for (const t of board.tables) r = drawTable(ws, t, r);
}

// ---- one sheet per section ----
function opening(ws, title, sentence, about, notes, span) {
  let r = 1;
  const wide = (row, text, font, chars) => { ws.mergeCells(row, 1, row, span); Object.assign(ws.getCell(row, 1), { value: clean(text), font: { name: 'Calibri', size: 11, ...font }, alignment: { vertical: 'middle', wrapText: true } }); ws.getRow(row).height = Math.max(18, 4 + 15 * lines(text, chars)); };
  const chars = () => Array.from({ length: span }, (_, i) => ws.getColumn(i + 1).width).reduce((s, w) => s + w, 0);
  wide(r, title, { size: 16, bold: true, color: argb(C.navy) }, chars()); ws.getRow(r).height = 28; r += 1;
  wide(r, sentence, { color: argb(C.ink) }, chars()); r += 1;
  for (const n of notes) { wide(r, n, { italic: true, color: argb(C.amberText) }, chars()); r += 1; }
  r += 1;
  const rest = chars() - ws.getColumn(1).width;
  for (const [label, text] of about) {
    Object.assign(ws.getCell(r, 1), { value: label, font: { name: 'Calibri', size: 11, bold: true, color: argb(C.navy) }, alignment: { vertical: 'top', wrapText: true }, fill: fill(C.card) });
    ws.mergeCells(r, 2, r, span);
    Object.assign(ws.getCell(r, 2), { value: clean(text), font: { name: 'Calibri', size: 11, color: argb(C.ink2) }, alignment: { vertical: 'top', wrapText: true }, fill: fill(C.card) });
    ws.getRow(r).height = Math.min(400, 4 + 15 * Math.max(lines(text, rest * 0.95), lines(label, ws.getColumn(1).width)));
    r += 1;
  }
  return r + 1;
}
const headCell = (cell, col) => Object.assign(cell, { value: col.label, note: col.note, border: box, fill: fill(C.navy), font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { vertical: 'middle', horizontal: 'left', wrapText: true } });
function guide(ws, columns, at, span) {
  let r = at;
  Object.assign(ws.getCell(r, 1), { value: 'What the columns mean', font: { name: 'Calibri', size: 12, bold: true, color: argb(C.navy) } }); r += 1;
  for (const c of columns) { Object.assign(ws.getCell(r, 1), { value: c.label, font: { name: 'Calibri', size: 11, bold: true, color: argb(C.ink) }, alignment: { vertical: 'top', wrapText: true } }); ws.mergeCells(r, 2, r, span); Object.assign(ws.getCell(r, 2), { value: c.note, font: { name: 'Calibri', size: 11, color: argb(C.ink2) }, alignment: { vertical: 'top', wrapText: true } }); r += 1; }
  return r;
}
const show = (v, type, tz) => (v === null || v === undefined ? '—' : type === 'date' || type === 'datetime' ? 'x'.repeat(type === 'date' ? 12 : 22) : ['money', 'amount', 'number'].includes(type) ? `${Number(v).toLocaleString('en-IN')}  ` : String(v));
function setWidths(ws, tables, tz) {
  const widths = [];
  for (const t of tables) t.columns.forEach((c, i) => {
    const longest = Math.max(...t.rows.slice(0, 500).map((r) => show(r[c.key], c.type, tz).length), 0);
    widths[i] = Math.max(widths[i] ?? 0, Math.min(46, Math.max(longest + 3, Math.min(20, c.label.length + 5), 12, i === 0 ? 26 : 0, Math.min(c.width ?? 0, 34))));
  });
  while (widths.length < 5) widths.push(20);
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  return widths.length;
}
const page = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
let serial = 0;
function detailSheet(wb, used, { title, sentence, about, notes = [], tables, tz }) {
  const ws = wb.addWorksheet(sheetName(title, used), { views: [{ showGridLines: false }], pageSetup: page });
  const span = setWidths(ws, tables, tz); const look = looks();
  let r = opening(ws, title, sentence, about, notes, span);
  tables.forEach((t, n) => {
    const head = `${t.title}${t.total > t.rows.length ? ` (first ${t.rows.length} of ${t.total})` : ''}`;
    Object.assign(ws.getCell(r, 1), { value: head, font: { name: 'Calibri', size: 12, bold: true, color: argb(C.navy) } }); r += 1;
    const first = r;
    if (n > 0 && t.rows.length) { serial += 1; ws.addTable({ name: `T${serial}_${n}`, ref: `A${r}`, headerRow: true, style: { theme: null, showRowStripes: false }, columns: t.columns.map((c) => ({ name: c.label, filterButton: true })), rows: t.rows.map((x) => t.columns.map((c) => x[c.key] ?? null)) }); }
    t.columns.forEach((c, i) => headCell(ws.getCell(r, i + 1), c)); ws.getRow(r).height = 30;
    t.rows.forEach((row, k) => {
      r += 1; let tall = 1; const line = ws.getRow(r);
      t.columns.forEach((c, i) => {
        const cell = line.getCell(i + 1); const v = typed(row[c.key], c.type, tz); const kind = v === '—' ? 'none' : typeof v; const banded = k % 2 === 1;
        cell.style = look(`${c.type}|${kind}|${banded}`, () => ({
          ...(kind !== 'none' && FMT[c.type] && { numFmt: FMT[c.type] }), border: box, font: { name: 'Calibri', size: 11, color: argb(C.ink), bold: c.type === 'status' }, ...(banded && { fill: fill(C.card) }),
          alignment: { vertical: 'middle', wrapText: kind === 'string', horizontal: kind === 'none' ? 'center' : kind === 'number' ? 'right' : 'left' },
        }));
        cell.value = v;
        if (c.type === 'status' && row.why) cell.note = row.why;
        if (typeof v === 'string') tall = Math.max(tall, lines(v, ws.getColumn(i + 1).width - 1));
      });
      line.height = Math.min(200, 5 + 15 * tall);
    });
    if (!t.rows.length) { r += 1; ws.mergeCells(r, 1, r, t.columns.length); Object.assign(ws.getCell(r, 1), { value: sentence, font: { name: 'Calibri', size: 11, italic: true, color: argb(C.sub) } }); } else if (n === 0) ws.autoFilter = `A${first}:${letter(t.columns.length)}${r}`;
    r += 2;
    r = guide(ws, t.columns, r, span) + 1;
  });
}

const LOGIN_COLUMNS = (filter) => [
  ['partner', 'Partner', 28, 'The partner who enrolled the person.'], ['person', 'Person', 26, 'The person\'s name. A deleted person keeps their name.'], ['email', 'Email', 30, 'The address they sign in with.'], ['product', 'Product', 24, 'Where they signed in.'],
  ['date', 'Date', 18, 'The day of the login, in the report\'s time zone.'], ['time', 'Time', 12, 'The time of the login, in the report\'s time zone.'], ...(filter.results === 'success' ? [] : [['result', 'Result', 34, 'Whether it worked, and why not.']]), ['method', 'Signed in with', 16, 'How they proved who they are. Only passwords are used here.'],
  ...(filter.extras.includes('device') ? [['device', 'Device & browser', 28, 'The family of device, browser and system.']] : []), ...(filter.extras.includes('duration') ? [['duration', 'Time spent', 16, 'From signing in to signing out, or to the last sign of use. "Not sent" when it is not known.']] : []),
];
const LOOK = { partner: { fill: '#1D3B5D', color: '#FFFFFF' }, product: { fill: '#F3F6FA', color: '#475569' }, total: { fill: C.greenFill, color: C.greenText }, none: { fill: '#FEF3C7', color: C.amberText } };
function loginSheet(wb, used, login, tz) {
  const ws = wb.addWorksheet(sheetName('Login history', used), { views: [{ showGridLines: false }], pageSetup: page, properties: { outlineLevelRow: 1, outlineProperties: { summaryBelow: true, summaryRight: true } } });
  const cols = LOGIN_COLUMNS(login.filter).map(([key, label, width, note]) => ({ key, label, width, note }));
  cols.forEach((c, i) => { ws.getColumn(i + 1).width = c.width; });
  let r = opening(ws, 'Login history', login.sentence, login.about, login.notes, cols.length);
  const look = looks(); const first = r; cols.forEach((c, i) => headCell(ws.getCell(r, i + 1), c)); ws.getRow(r).height = 30;
  for (const row of login.rows) {
    r += 1; const line = ws.getRow(r); const band = LOOK[row.kind];
    if (row.kind === 'login') {
      const wall = wallClock(row.at, tz);
      cols.forEach((c, i) => { 
        const cell = line.getCell(i + 1); const numFmt = { date: FMT.day, time: FMT.time }[c.key]; const red = c.key === 'result' && row.result.startsWith('✗');
        cell.style = look(`${numFmt}|${red}`, () => ({ ...(numFmt && { numFmt }), font: { name: 'Calibri', size: 11, color: argb(red ? C.redText : C.ink) }, border: box, alignment: { vertical: 'middle', horizontal: 'left' } }));
        cell.value = numFmt ? wall : clean(row[c.key]) ?? '—';
      });
      line.outlineLevel = 1; line.hidden = true;
    } else {
      cols.forEach((c, i) => { Object.assign(ws.getCell(r, i + 1), { fill: fill(band.fill), font: { name: 'Calibri', size: row.kind === 'partner' ? 12 : 11, bold: ['partner', 'total'].includes(row.kind), italic: row.kind === 'none', color: argb(band.color) }, border: { top: box.top, bottom: row.kind === 'total' ? { style: 'medium', color: argb(C.green) } : box.bottom }, alignment: { vertical: 'middle' } }); });
      if (row.kind === 'partner') ws.getCell(r, 1).value = clean(row.text);
      else { ws.getCell(r, 1).value = clean(row.partner); ws.getCell(r, 2).value = clean(row.person); ws.getCell(r, 3).value = clean(row.email) ?? '—'; ws.getCell(r, 4).value = clean(row.text); }
    }
  }
  if (r > first) ws.autoFilter = `A${first}:${letter(cols.length)}${r}`;
  guide(ws, cols, r + 2, cols.length);
}

/** model comes from model.js. `draw` is replaced in tests to prove that a failed picture never fails the file. */
export async function composeWorkbook(model, { draw = toPng } = {}) {
  const wb = new ExcelJS.Workbook(); const used = new Set();
  wb.creator = model.product; wb.created = model.madeAt; wb.modified = model.madeAt; wb.title = model.subject;
  await summarySheet(wb, model, used, draw);
  const covers = [['Covers', `${model.covers} · Products: ${PRODUCT.label}`], ['Dates', `${model.period.label}. Made ${model.madeLabel}.`]];
  for (const s of model.sections) detailSheet(wb, used, { title: s.label, sentence: s.sentence, about: [...covers, ...s.lines], tables: s.tables, tz: model.tz });
  for (const s of model.sheets) detailSheet(wb, used, { title: s.label, sentence: s.sentence, about: [...covers, ...s.lines], tables: s.tables, tz: model.tz });
  if (model.login) loginSheet(wb, used, model.login, model.tz);
  return wb;
}
export const buildWorkbook = async (model, options) => Buffer.from(await (await composeWorkbook(model, options)).xlsx.writeBuffer());

// ---- reading a finished file back for the screen ----
const hex = (color) => (color?.argb ? `#${color.argb.slice(2)}` : undefined);
const D = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const T = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });
const dow = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' });
function shown(v, z = '') {
  if (v instanceof Date) { const day = `${z.includes('ddd') ? `${dow.format(v)} ` : ''}${D.format(v)}`; return !z.includes('h:') ? day : z.includes('d') ? `${day}, ${T.format(v)}` : T.format(v); }
  if (typeof v !== 'number') return v;
  if (z.includes('%')) return `${Math.round(v * 100)}%`;
  const places = z.includes('.00') ? 2 : 0;
  return `${z.includes('₹') ? '₹' : ''}${v.toLocaleString('en-IN', { minimumFractionDigits: places, maximumFractionDigits: z ? places : 2 })}`;
}
/** The stored file, read back from its own bytes. */
export async function viewFile(buffer) { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer); return viewWorkbook(wb); }
/** Interface B's workbook shape. `w` is the text Excel would show. */
export function viewWorkbook(wb) {
  const images = [];
  const sheets = wb.worksheets.map((ws) => {
    const width = Math.max(1, ws.actualColumnCount, ...(ws.model.merges ?? []).map((m) => columnCount(m.split(':')[1])));
    const count = ws.rowCount; const hiddenRows = []; const rowHeights = []; const rows = [];
    for (let r = 1; r <= count; r += 1) {
      const line = ws.getRow(r); rowHeights.push(line.height ? Math.round(line.height * (4 / 3)) : 20); if (line.hidden) hiddenRows.push(r - 1);
      const cells = Array.from({ length: width }, (_, i) => {
        const cell = line.getCell(i + 1);
        if (cell.isMerged && cell.master !== cell) return null;
        const raw = cell.value; const rich = raw?.richText?.map((x) => ({ text: x.text, color: hex(x.font?.color), bold: Boolean(x.font?.bold) })); const v = rich ? rich.map((x) => x.text).join('') : raw;
        const paint = cell.fill?.type === 'pattern' ? hex(cell.fill.fgColor) : undefined;
        if ((v === null || v === undefined || v === '') && !paint) return null;
        const f = cell.font ?? {}; const color = hex(f.color); const note = typeof cell.note === 'string' ? cell.note : cell.note?.texts?.map((x) => x.text).join('');
        return { v: v instanceof Date ? v.toISOString() : v ?? '', t: v instanceof Date ? 'd' : typeof v === 'number' ? 'n' : 's', w: String(shown(v, cell.numFmt) ?? ''), ...(cell.numFmt && cell.numFmt !== 'General' && { z: cell.numFmt }), ...(f.bold && { bold: true }), ...(f.italic && { italic: true }), ...(f.size && f.size !== 11 && { size: f.size }), ...(cell.alignment?.horizontal && { align: cell.alignment.horizontal }), ...(cell.alignment?.wrapText && { wrap: true }), ...(paint && { fill: paint }), ...(color && { color }), ...(note && { note }), ...(rich && { rich }) };
      });
      while (cells.length && cells.at(-1) === null) cells.pop();
      rows.push(cells);
    }
    const media = ws.getImages().map((im) => {
      const { nativeCol, nativeColOff, nativeRow } = im.range.tl; const left = Array.from({ length: nativeCol }, (_, i) => px(ws.getColumn(i + 1).width)).reduce((s, n) => s + n, 0) + Math.round(nativeColOff / 9525);
      return { sheet: ws.name, x: left, y: rowHeights.slice(0, nativeRow).reduce((s, h) => s + h, 0), ...im.range.ext, src: `data:image/png;base64,${Buffer.from(wb.getImage(im.imageId).buffer).toString('base64')}` };
    });
    images.push(...media);
    const auto = ws.autoFilter; const merges = (ws.model.merges ?? []).map((m) => { const [s, e] = m.split(':').map(cellRef); return { s, e }; });
    return {
      name: ws.name, frozenRows: ws.views[0]?.state === 'frozen' ? ws.views[0].ySplit ?? 0 : 0, autofilter: auto ? (typeof auto === 'string' ? auto : `${auto.from}:${auto.to}`) : null, headerRow: auto ? cellRef(String(typeof auto === 'string' ? auto : auto.from).split(':')[0]).r : null,
      columns: Array.from({ length: width }, (_, i) => ({ width: ws.getColumn(i + 1).width ?? 9 })), rowHeights, hiddenRows, rows, merges, totalRows: count, truncated: false,
    };
  });
  return { sheets, images };
}
const columnCount = (ref) => cellRef(ref).c + 1;
function cellRef(ref) { const [, l, n] = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return { r: Number(n) - 1, c: [...l].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1 }; }
