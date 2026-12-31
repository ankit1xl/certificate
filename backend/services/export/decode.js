// featureos:export-anywhere@1.0.1
import path from 'node:path';
import zlib from 'node:zlib';
import ExcelJS from 'exceljs';
import { parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { SSF, utils } from 'xlsx';
import { DELIMITERS } from './builders/delimited.js';
import { readZip } from './zipFile.js';

/** Turns finished bytes into something a browser can draw. Nothing here sees the source rows. */
const TEXT_CAP = 2 * 1024 * 1024;
const PAGE_CAP = 5;
const plural = (n, word) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;
function capText(text) {
  if (text.length <= TEXT_CAP) return { text };
  return { text: text.slice(0, text.lastIndexOf('\n', TEXT_CAP) + 1 || TEXT_CAP), cut: true };
}

function xlsxCell(cell) {
  const { value } = cell;
  if (value === null || value === undefined) return null;
  const style = { ...(cell.font?.bold && { bold: true }), ...(cell.alignment?.horizontal && { align: cell.alignment.horizontal }) };
  const z = cell.numFmt && cell.numFmt !== 'General' ? { z: cell.numFmt } : {};
  // `w` is the text Excel shows, so the browser does not need a number-format library.
  if (value instanceof Date) {
    const serial = value.getTime() / 86_400_000 + 25_569;
    return { v: value.toISOString().slice(0, 19), t: 'd', ...z, w: SSF.format(cell.numFmt, serial), ...style };
  }
  if (typeof value === 'number') return { v: value, t: 'n', ...z, w: z.z ? SSF.format(z.z, value) : String(value), ...style };
  if (typeof value === 'boolean') return { v: value, t: 'b', w: String(value).toUpperCase(), ...style };
  return { v: String(value), t: 's', ...style };
}
async function xlsx(buffer) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  const sheets = book.worksheets.map((sheet) => {
    const columns = Array.from({ length: sheet.columnCount }, (_, i) => ({ width: sheet.getColumn(i + 1).width ?? 9 }));
    const rows = [];
    sheet.eachRow({ includeEmpty: true }, (row) => rows.push(columns.map((_, i) => xlsxCell(row.getCell(i + 1)))));
    return { name: sheet.name, frozenRows: sheet.views?.[0]?.state === 'frozen' ? sheet.views[0].ySplit ?? 0 : 0, autofilter: Boolean(sheet.autoFilter), columns, rows, merges: (sheet.model.merges ?? []).map((m) => utils.decode_range(m)) };
  });
  const data = sheets.filter((s) => s.frozenRows);
  return {
    view: { kind: 'workbook', sheets },
    facts: [plural(sheets.length, 'sheet'), ...(data.length && data.every((s) => s.rows[0]?.every((c) => !c || c.bold)) ? ['frozen bold header'] : []), ...(data.some((s) => s.autofilter) ? ['autofilter'] : [])],
  };
}

function delimited(buffer, { options, format }) {
  const bom = buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf;
  const encoding = options.encoding === 'windows-1252' ? 'windows-1252' : 'utf-8';
  const name = options.delimiter ?? (format === 'tsv' ? 'tab' : 'comma');
  const { text, cut } = capText(new TextDecoder(encoding).decode(buffer));
  return {
    view: { kind: 'delimited', text, delimiter: DELIMITERS[name], encoding, bom }, cut,
    facts: [`${name} separated`, encoding === 'utf-8' ? `UTF-8 ${bom ? 'with' : 'without'} BOM` : 'Windows-1252', 'header in line 1'],
  };
}
const SHAPES = {
  json: (text) => { const rows = JSON.parse(text); return Array.isArray(rows) ? `array of ${plural(rows.length, 'object')}` : 'object'; },
  ndjson: (text) => `${plural(text.split('\n').filter(Boolean).length, 'line')}, each a whole document`,
  xml: (text) => `root element <${/<([\p{L}_][^\s/>]*)[^>]*>/u.exec(text.replace(/<\?.*?\?>|<!--.*?-->/gs, ''))?.[1]}>, declared ${/encoding="([^"]+)"/.exec(text)?.[1]}`,
  sql: (text) => {
    const tables = [...text.matchAll(/^CREATE TABLE "((?:[^"]|"")+)"/gm)].map((m) => m[1]);
    const count = tables.length + [...text.matchAll(/^INSERT INTO "/gm)].length;
    return `${tables.length === 1 ? 'table' : 'tables'} ${tables.join(', ')}, ${plural(count, 'statement')}`;
  },
};
const plainText = (language) => (buffer) => {
  const whole = buffer.toString('utf8');
  const { text, cut } = capText(whole);
  const shape = SHAPES[language](whole);
  return { view: { kind: 'text', language, text, shape }, facts: [shape, ...(language === 'sql' ? ['PostgreSQL syntax'] : [])], cut };
};
function pdf(buffer) {
  const raw = buffer.toString('latin1');
  const pages = [...raw.matchAll(/\/Type \/Page\b(?!s)/g)].length;
  const [, w, h] = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(raw) ?? [];
  return {
    view: { kind: 'pdf', base64: buffer.toString('base64'), pages, shownPages: Math.min(pages, PAGE_CAP) }, cut: pages > PAGE_CAP,
    facts: [plural(pages, 'page'), `A4 ${Number(w) > Number(h) ? 'landscape' : 'portrait'}`, 'header repeats on every page'],
  };
}
async function parquet(buffer) {
  const file = new Uint8Array(buffer).buffer;
  const metadata = await parquetMetadataAsync(file);
  const compressors = { GZIP: (b) => new Uint8Array(zlib.gunzipSync(b)), ZSTD: (b) => new Uint8Array(zlib.zstdDecompressSync(b)) };
  const objects = Number(metadata.num_rows) ? await parquetReadObjects({ file, metadata, compressors }) : [];
  const schema = metadata.schema.slice(1).map((c) => ({ column: c.name, type: typeName(c), nullable: c.repetition_type !== 'REQUIRED' }));
  const codec = metadata.row_groups[0]?.columns[0].meta_data.codec;
  const rows = objects.map((o) => schema.map(({ column }) => { const v = o[column]; return typeof v === 'bigint' ? Number(v) : v ?? null; }));
  return { view: { kind: 'parquet', schema, rows }, facts: ['decoded from the file', plural(schema.length, 'typed column'), ...(codec ? [codec === 'UNCOMPRESSED' ? 'not compressed' : `${codec.toLowerCase()} compression`] : [])] };
}
function typeName(c) {
  if (c.converted_type === 'DECIMAL') return `DECIMAL(${c.precision}, ${c.scale})`;
  if (c.converted_type === 'TIMESTAMP_MICROS') return 'TIMESTAMP(MICROS, UTC)';
  if (c.converted_type === 'DATE') return 'DATE';
  return c.converted_type === 'UTF8' ? 'BYTE_ARRAY (UTF8)' : c.type;
}
async function archive(buffer, data) {
  const entries = [];
  let cut = false;
  for (const entry of readZip(buffer)) {
    const format = path.extname(entry.path).slice(1);
    const inner = format === 'txt' ? { view: { kind: 'text', language: 'text', text: entry.buffer.toString('utf8'), shape: 'export summary' } } : await DECODERS[format](entry.buffer, { ...data, format });
    cut ||= Boolean(inner.cut);
    entries.push({ path: entry.path, format, size: entry.size, view: inner.view });
  }
  const total = entries.reduce((s, e) => s + e.size, 0);
  return { view: { kind: 'archive', entries }, cut, facts: [`${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`, `${plural(total, 'byte')} uncompressed`] };
}
const DECODERS = {
  xlsx, csv: delimited, tsv: delimited, json: plainText('json'), ndjson: plainText('ndjson'), xml: plainText('xml'), sql: plainText('sql'), pdf, parquet, zip: archive,
  md: (b) => { const { text, cut } = capText(b.toString('utf8')); return { view: { kind: 'markdown', text }, cut, facts: ['GitHub-flavoured table', 'aligned by type'] }; },
  html: (b) => { const { text, cut } = capText(b.toString('utf8')); return { view: { kind: 'html', html: text }, cut, facts: ['one self-contained file', 'styles inline'] }; },
};
/** data: { format, options } as sent. A compressed export decodes as the archive it is. */
export const decode = (buffer, data) => DECODERS[data.options.compress ? 'zip' : data.format](buffer, data);
