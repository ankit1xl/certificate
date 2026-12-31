// featureos:export-anywhere@1.0.1
import { dayText } from './values.js';
import { zipEntries } from './zipFile.js';

// Loaded when first needed: a thread that writes a CSV has no use for the PDF and Excel libraries.
const from = (file, name = 'default') => async (data) => (await import(`./builders/${file}.js`))[name](data);

export const FORMATS = {
  xlsx: { label: 'Excel', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', build: from('xlsx') },
  csv: { label: 'CSV', type: 'text/csv; charset=utf-8', build: from('delimited', 'buildCsv') },
  tsv: { label: 'TSV', type: 'text/tab-separated-values; charset=utf-8', build: from('delimited', 'buildTsv') },
  json: { label: 'JSON', type: 'application/json; charset=utf-8', build: from('json', 'buildJson') },
  ndjson: { label: 'NDJSON', type: 'application/x-ndjson; charset=utf-8', build: from('json', 'buildNdjson') },
  xml: { label: 'XML', type: 'application/xml; charset=utf-8', build: from('xml') },
  pdf: { label: 'PDF', type: 'application/pdf', build: from('pdf') },
  html: { label: 'HTML', type: 'text/html; charset=utf-8', build: from('html') },
  md: { label: 'Markdown', type: 'text/markdown; charset=utf-8', build: from('markdown') },
  sql: { label: 'SQL', type: 'application/sql; charset=utf-8', build: from('sql') },
  parquet: { label: 'Parquet', type: 'application/vnd.apache.parquet', build: from('parquet') },
  zip: { label: 'All (zip)', type: 'application/zip', build: from('zip') },
};

/** Zip entries carry the day of the export, not the second, so repeating an export repeats its bytes. */
export const entryDate = (at) => new Date(`${dayText(at)}T00:00:00Z`);
export const infoText = (info) => Buffer.from(`${info.map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n`);
const isCompressed = ({ format, options }) => options.compress && format !== 'zip';

export const fileName = (data) => `${data.stem}.${isCompressed(data) ? 'zip' : data.format}`;
export function contentType(data) {
  if (isCompressed(data)) return FORMATS.zip.type;
  const { type } = FORMATS[data.format];
  return ['csv', 'tsv'].includes(data.format) && data.options.encoding === 'windows-1252' ? type.replace('utf-8', 'windows-1252') : type;
}
/** The only way a file is ever made: Export, Preview, archives and background jobs all end up here. */
export async function buildFile(data) {
  const buffer = await FORMATS[data.format].build(data);
  if (!isCompressed(data)) return buffer;
  return zipEntries([
    { path: `${data.stem}.${data.format}`, buffer }, ...(data.options.cover ? [{ path: `${data.stem}-info.txt`, buffer: infoText(data.info) }] : []),
  ], entryDate(data.generatedAt));
}
