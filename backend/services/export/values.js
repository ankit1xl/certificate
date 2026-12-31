// featureos:export-anywhere@1.0.1
/** How a stored value turns into a cell. Shared by every builder, so two formats can never disagree about a value. */
export const ZONE = { name: 'Asia/Kolkata', offset: '+05:30', ms: 330 * 60_000 };
export const DEFAULT_CURRENCY = 'INR';
const SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

const two = (n) => String(n).padStart(2, '0');
/** The same instant with the local wall clock in its UTC fields. India has no daylight saving, so the shift is fixed. */
export const wall = (date) => new Date(date.getTime() + ZONE.ms);

export function dayText(date, format = 'iso') {
  const d = wall(date);
  const [y, m, day] = [String(d.getUTCFullYear()).padStart(4, '0'), two(d.getUTCMonth() + 1), two(d.getUTCDate())];
  if (format === 'dmy') return `${day}/${m}/${y}`;
  return format === 'mdy' ? `${m}/${day}/${y}` : `${y}-${m}-${day}`;
}
export function timeText(date) {
  const d = wall(date);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
}
/** 2026-12-31T14:05:09.120+05:30 */
export function isoWithOffset(date) {
  const ms = date.getUTCMilliseconds();
  return `${dayText(date)}T${timeText(date)}${ms ? `.${String(ms).padStart(3, '0')}` : ''}${ZONE.offset}`;
}
export const dateText = (date, type, format) => (type === 'date' ? dayText(date, format) : `${dayText(date, format)} ${timeText(date)}`);

export const isNumeric = (type) => ['number', 'money', 'percent'].includes(type);
export const alignRight = (type) => isNumeric(type) || type === 'date' || type === 'datetime';

/** Database value -> plain value that survives a trip to a worker thread. Missing, blank and not-a-number are all empty. */
export function plain(value, type) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (Array.isArray(value)) { const list = value.map((v) => plain(v)).filter((v) => v !== null); return list.length ? list : null; }
  if (typeof value === 'object') {
    if (value._bsontype) return String(value);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  }
  if (isNumeric(type)) { const n = Number(value); return Number.isFinite(n) ? n : null; }
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  if ((type === 'date' || type === 'datetime') && typeof value === 'string') return plain(new Date(value));
  return value;
}

// Money is paise in the database and rupees in a file. A percent is 12.4 in the database and the fraction 0.124 in a file.
export const major = (minor) => minor / 100;
export const fraction = (percent) => Number((percent / 100).toFixed(8));
export function numberOf(value, type) {
  if (type === 'money') return major(value);
  return type === 'percent' ? fraction(value) : value;
}

const optionLabels = new WeakMap();
export function enumLabel(column, value) {
  if (!column.options) return String(value);
  if (!optionLabels.has(column)) optionLabels.set(column, new Map(column.options.map((o) => (typeof o === 'object' ? [String(o.value), o.label] : [String(o), String(o)]))));
  return optionLabels.get(column).get(String(value)) ?? String(value);
}
/** Text of a non-numeric, non-date value. `labels` picks the words shown on screen over the stored code. */
export function textOf(value, column, labels = true) {
  if (Array.isArray(value)) return value.map((v) => textOf(v, column, labels)).join('; ');
  if (value instanceof Date) return isoWithOffset(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return labels ? enumLabel(column, value) : String(value);
}

const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 20 });
const amount = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function moneyText(minor, currency) {
  const text = amount.format(Math.abs(major(minor)));
  const symbol = currency === null ? '' : SYMBOLS[currency] ?? `${currency} `;
  return `${minor < 0 ? '-' : ''}${symbol}${text}`;
}
/** What a person reads in PDF, HTML and Markdown. */
export function displayText(value, column, { dateFormat, currency = null } = {}) {
  if (value === null) return '';
  if (value instanceof Date) return dateText(value, column.type, dateFormat);
  if (column.type === 'money') return moneyText(value, currency);
  if (column.type === 'percent') return `${grouped.format(value)}%`;
  if (column.type === 'number') return grouped.format(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return textOf(value, column);
}

/** Characters XML 1.0 cannot hold at all. */
// eslint-disable-next-line no-control-regex
export const xmlSafe = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
export const xmlEscape = (s) => xmlSafe(s).replace(/[&<>"\r]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\r': '&#13;' })[c]);

/** Headers must be unique wherever they become keys. */
export function uniqueNames(names) {
  const seen = new Set();
  return names.map((name) => {
    let candidate = name;
    for (let i = 2; seen.has(candidate.toLowerCase()); i += 1) candidate = `${name} (${i})`;
    seen.add(candidate.toLowerCase());
    return candidate;
  });
}
