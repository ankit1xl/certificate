/* featureos:export-anywhere@1.0.1 */

/** factor: size of the format against 14 bytes a cell. uses: the options the format understands. */
export const FORMATS = [
  { value: 'xlsx', label: 'Excel', ext: '.xlsx', tag: 'XLS', factor: 1.35, uses: ['dateFormat', 'sheetPerGroup', 'cover', 'compress'],
    get: ['Header row bold and frozen, filters switched on', 'Columns sized to their content, so nothing shows as ####', 'Numbers stay numbers and dates stay dates, not text', 'Money carries its currency format, right-aligned'] },
  { value: 'csv', label: 'CSV', ext: '.csv', tag: 'CSV', factor: 1, uses: ['delimiter', 'encoding', 'dateFormat', 'cover', 'compress'],
    get: ['Commas, quotes and line breaks inside values are quoted correctly', 'Accents open correctly in Excel', 'Raw numbers, with no symbols or separators', 'Values that look like formulas are made safe', 'Leading zeros survive'] },
  { value: 'tsv', label: 'TSV', ext: '.tsv', tag: 'TSV', factor: 1, uses: ['delimiter', 'encoding', 'dateFormat', 'cover', 'compress'],
    get: ['Tab separated, ready to paste into a spreadsheet', 'Tabs, quotes and line breaks inside values are quoted correctly', 'Raw numbers, with no symbols or separators', 'Values that look like formulas are made safe'] },
  { value: 'json', label: 'JSON', ext: '.json', tag: '{ }', factor: 2.4, uses: ['dateFormat', 'cover', 'compress'],
    get: ['One array with one object for each row', 'Keys follow the column order on screen', 'Numbers and true or false values are typed', 'Blanks are null'] },
  { value: 'ndjson', label: 'NDJSON', ext: '.ndjson', tag: 'NDJ', factor: 2.2, uses: ['dateFormat', 'cover', 'compress'],
    get: ['One object on each line, so any size can be streamed', 'Keys follow the column order on screen', 'Numbers and true or false values are typed', 'Blanks are null'] },
  { value: 'xml', label: 'XML', ext: '.xml', tag: '</>', factor: 3, uses: ['dateFormat', 'cover', 'compress'],
    get: ['One row element for each record, in column order', 'Values are escaped and the file is declared UTF-8', 'The original label is kept when a name had to change'] },
  { value: 'pdf', label: 'PDF', ext: '.pdf', tag: 'PDF', factor: 2.2, uses: ['orientation', 'dateFormat', 'cover', 'compress'],
    get: ['The header row repeats on every page', 'Turns to landscape when the table is wide', 'Long values wrap instead of being cut off', 'Title, who exported it, the time and the page number on every page'] },
  { value: 'html', label: 'HTML', ext: '.html', tag: '<h>', factor: 2.6, uses: ['dateFormat', 'cover', 'compress'],
    get: ['One file that opens in any browser, with nothing to download', 'A real table, so it can be pasted into a spreadsheet', 'The header repeats when it is printed'] },
  { value: 'md', label: 'Markdown', ext: '.md', tag: 'MD', factor: 1.4, uses: ['dateFormat', 'cover', 'compress'],
    get: ['A GitHub-style table, aligned by column type', 'Pipes, backticks and line breaks are escaped', 'Columns are padded, so the raw file is readable too'] },
  { value: 'sql', label: 'SQL', ext: '.sql', tag: 'SQL', factor: 1.7, uses: ['cover', 'compress'],
    get: ['A CREATE TABLE with types taken from the columns', 'INSERT statements in batches, so large files import safely', 'Names are quoted and values are escaped', 'Dates are always ISO, so no database reads them backwards'] },
  { value: 'parquet', label: 'Parquet', ext: '.parquet', tag: 'PQ', factor: 0.5, uses: ['compression', 'cover', 'compress'],
    get: ['A real typed schema, so nothing has to guess', 'Money is an exact decimal, never a rounded one', 'Times are stored in UTC, and blanks are real nulls', 'Column names are the field names, with the labels kept as metadata'] },
  { value: 'zip', label: 'All (zip)', ext: '.zip', tag: 'ZIP', uses: ['bundle', 'dateFormat', 'cover'],
    get: ['The same rows, once for each format you tick', 'Every file follows its own rules above', 'A text file with the full filter summary is always included', 'One level, no folders'] },
];
export const formatOf = (value) => FORMATS.find((f) => f.value === value) ?? FORMATS[0];

/** These have no room for the filter summary, so it travels beside them. */
export const SUMMARY_APART = ['csv', 'tsv', 'json', 'ndjson'];
export const BUNDLE = ['xlsx', 'csv', 'json', 'pdf'];
export const DEFAULTS = {
  delimiter: { csv: 'comma', tsv: 'tab' }, encoding: 'utf-8-bom', dateFormat: 'iso', orientation: 'auto', sheetPerGroup: false,
  compression: 'snappy', bundle: ['xlsx', 'csv', 'pdf'], cover: true, compress: false,
};
export const CHOICES = {
  delimiter: [['comma', 'Comma ,'], ['semicolon', 'Semicolon ;'], ['tab', 'Tab'], ['pipe', 'Pipe |']],
  encoding: [['utf-8-bom', 'UTF-8 with BOM (opens right in Excel)'], ['utf-8', 'UTF-8'], ['windows-1252', 'Windows-1252']],
  dateFormat: [['iso', 'ISO 8601: 2026-09-23'], ['dmy', 'DD/MM/YYYY: 23/09/2026'], ['mdy', 'MM/DD/YYYY: 09/23/2026']],
  orientation: [['auto', 'Auto: landscape when the table is wide'], ['landscape', 'Landscape'], ['portrait', 'Portrait']],
  compression: [['snappy', 'Snappy: fastest to read'], ['zstd', 'Zstandard: smallest file'], ['gzip', 'gzip: widest support'], ['none', 'None']],
};
for (const [k, list] of Object.entries(CHOICES)) CHOICES[k] = list.map(([value, label]) => ({ value, label }));

/** Only the options the format understands are sent, so a choice left over from another format has no effect. */
export function optionsFor(format, options) {
  const picked = Object.fromEntries(formatOf(format).uses.map((k) => [k, options[k]]));
  if (picked.delimiter) picked.delimiter = options.delimiter[format];
  return picked;
}
const ZIPPED = 0.35;
export function estimate(format, options, rows, columns) {
  const factor = format === 'zip' ? options.bundle.reduce((sum, f) => sum + formatOf(f).factor, 0) * ZIPPED
    : formatOf(format).factor * (options.compress ? ZIPPED : 1);
  return rows * columns * 14 * factor;
}
export function bytes(n) {
  if (n < 1024) return `${Math.round(n)} bytes`;
  const [value, unit] = n < 1024 ** 2 ? [n / 1024, 'KB'] : n < 1024 ** 3 ? [n / 1024 ** 2, 'MB'] : [n / 1024 ** 3, 'GB'];
  return `${value < 10 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ${unit}`;
}
export const plural = (n, word) => `${new Intl.NumberFormat('en-IN').format(n)} ${n === 1 ? word.replace(/s$/, '') : word}`;
