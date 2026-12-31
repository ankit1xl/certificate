// featureos:export-anywhere@1.0.1
import { single } from '../table.js';
import { dateText, dayText, isoWithOffset, numberOf, uniqueNames } from '../values.js';

const dateValue = (value, column, format) => {
  if (format !== 'iso') return dateText(value, column.type, format);
  return column.type === 'date' ? dayText(value) : isoWithOffset(value);
};
function objects(data, { open, pair, close }) {
  const { columns, rows } = single(data);
  const keys = uniqueNames(columns.map((c) => c.label)).map((k) => JSON.stringify(k));
  const cell = (value, column) => {
    if (value instanceof Date) return JSON.stringify(dateValue(value, column, data.options.dateFormat));
    return JSON.stringify(typeof value === 'number' ? numberOf(value, column.type) : value);
  };
  // Written by hand because an object would move number-like labels ("2026") in front of the others.
  return rows.map((r) => open + r.map((v, i) => keys[i] + pair + cell(v, columns[i])).join(close[0]) + close[1]);
}
export function buildJson(data) {
  const rows = objects(data, { open: '  {\n    ', pair: ': ', close: [',\n    ', '\n  }'] });
  return Buffer.from(rows.length ? `[\n${rows.join(',\n')}\n]\n` : '[]\n');
}
export function buildNdjson(data) {
  return Buffer.from(objects(data, { open: '{', pair: ':', close: [',', '}'] }).map((l) => `${l}\n`).join(''));
}
