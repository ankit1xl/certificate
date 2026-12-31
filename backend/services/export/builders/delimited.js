// featureos:export-anywhere@1.0.1
import AppError from '../../../utils/AppError.js';
import { single } from '../table.js';
import { dateText, numberOf, textOf } from '../values.js';

export const DELIMITERS = { comma: ',', semicolon: ';', tab: '\t', pipe: '|' };

// Bytes 0-255 read as Windows-1252, turned round.
const WINDOWS_1252 = new Map([...new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_, i) => i))].map((c, i) => [c, i]));
function encode(text, encoding) {
  if (encoding !== 'windows-1252') return Buffer.from(encoding === 'utf-8' ? text : `\uFEFF${text}`, 'utf8');
  const bytes = Buffer.alloc(text.length);
  let n = 0;
  for (const char of text) {
    const byte = WINDOWS_1252.get(char);
    // Writing "?" instead would lose data without telling anyone.
    if (byte === undefined) throw new AppError(422, `Windows-1252 cannot hold the character "${char}". Choose UTF-8 instead.`, { code: 'ENCODING' });
    bytes[n] = byte; n += 1;
  }
  return bytes.subarray(0, n);
}

/** Spreadsheets run text that starts with these characters as a formula. */
const guard = (text) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

const make = (fallback) => function build(data) {
  const { delimiter, encoding, dateFormat } = data.options;
  const mark = DELIMITERS[delimiter ?? fallback];
  const quote = (text) => (text.includes(mark) || /["\r\n]/.test(text) || /^\s|\s$/.test(text) || /^0\d/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
  const { columns, rows } = single(data);
  const cell = (value, column) => {
    if (value === null) return '';
    if (value instanceof Date) return quote(dateText(value, column.type, dateFormat));
    if (typeof value === 'number') return String(numberOf(value, column.type));
    if (typeof value === 'boolean') return String(value);
    return quote(guard(textOf(value, column)));
  };
  const lines = [columns.map((c) => quote(guard(c.label))).join(mark), ...rows.map((r) => r.map((v, i) => cell(v, columns[i])).join(mark))];
  return encode(`${lines.join('\r\n')}\r\n`, encoding);
};
export const buildCsv = make('comma');
export const buildTsv = make('tab');
