// featureos:export-anywhere@1.0.1
import zlib from 'node:zlib';
import { parquetWriteBuffer } from 'hyparquet-writer';
import AppError from '../../../utils/AppError.js';
import { single } from '../table.js';
import { dayText, numberOf, textOf, uniqueNames, ZONE } from '../values.js';

const CODECS = { snappy: 'SNAPPY', zstd: 'ZSTD', gzip: 'GZIP', none: 'UNCOMPRESSED' };
// The writer only brings Snappy; Node supplies the other two.
const compressors = { GZIP: (b) => zlib.gzipSync(b), ZSTD: (b) => zlib.zstdCompressSync(b) };
const GROUP_ROWS = 1_000_000; const GROUP_BYTES = 128 * 1024 * 1024;
const TEXT = { type: 'BYTE_ARRAY', converted_type: 'UTF8', logical_type: { type: 'STRING' } };

/** Physical type and converter for one column. Money becomes an exact decimal straight from paise. */
function typed(column, values) {
  if (column.type === 'money') return [{ type: 'INT64', converted_type: 'DECIMAL', logical_type: { type: 'DECIMAL', precision: 18, scale: 2 }, precision: 18, scale: 2 }, (v) => BigInt(Math.round(v))];
  if (column.type === 'datetime') return [{ type: 'INT64', converted_type: 'TIMESTAMP_MICROS', logical_type: { type: 'TIMESTAMP', isAdjustedToUTC: true, unit: 'MICROS' } }, (v) => v];
  if (column.type === 'date') return [{ type: 'INT32', converted_type: 'DATE', logical_type: { type: 'DATE' } }, (v) => new Date(`${dayText(v)}T00:00:00Z`)];
  if (column.type === 'boolean') return [{ type: 'BOOLEAN' }, Boolean];
  if (column.type === 'percent') return [{ type: 'DOUBLE' }, (v) => numberOf(v, 'percent')];
  if (column.type === 'number') return values.every((v) => v === null || Number.isSafeInteger(v)) ? [{ type: 'INT64' }, BigInt] : [{ type: 'DOUBLE' }, Number];
  return [TEXT, (v) => textOf(v, column, false)];
}
export default function buildParquet(data) {
  const codec = CODECS[data.options.compression];
  if (codec === 'ZSTD' && !zlib.zstdCompressSync) throw new AppError(422, 'Zstandard is not available on this server. Choose Snappy instead.', { code: 'CODEC' });
  const { columns, rows } = single(data);
  const names = uniqueNames(columns.map((c) => c.key));
  const schema = [{ name: 'root', num_children: columns.length }];
  const columnData = columns.map((column, i) => {
    const values = rows.map((r) => r[i]);
    const [element, convert] = typed(column, values);
    schema.push({ name: names[i], repetition_type: 'OPTIONAL', ...element });
    return { name: names[i], data: values.map((v) => (v === null ? null : convert(v))) };
  });
  const sample = rows.slice(0, 1000);
  const rowBytes = sample.length ? Buffer.byteLength(JSON.stringify(sample)) / sample.length : 1;
  const kvMetadata = [
    { key: 'title', value: data.name },
    { key: 'column_labels', value: JSON.stringify(Object.fromEntries(columns.map((c, i) => [names[i], c.label]))) },
    { key: 'timezone', value: ZONE.name },
    { key: 'column_timezones', value: JSON.stringify(Object.fromEntries(columns.flatMap((c, i) => (c.type === 'datetime' ? [[names[i], ZONE.name]] : [])))) },
    ...(data.options.cover ? [{ key: 'export_info', value: data.info.map(([k, v]) => `${k}: ${v}`).join('\n') }] : []),
  ];
  return Buffer.from(parquetWriteBuffer({ columnData, schema, codec, compressors, kvMetadata, createdBy: 'certification-platform export', rowGroupSize: Math.max(1, Math.min(GROUP_ROWS, Math.floor(GROUP_BYTES / rowBytes))) }));
}
