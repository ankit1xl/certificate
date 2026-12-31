// featureos:export-anywhere@1.0.1
import { single } from '../table.js';
import { dateText, dayText, isoWithOffset, numberOf, textOf, uniqueNames, xmlEscape, xmlSafe } from '../values.js';

function elementName(label) {
  const name = label.normalize('NFC').replace(/[^\p{L}\p{N}_.-]+/gu, '_');
  return /^[\p{L}_]/u.test(name) && !/^xml/i.test(name) ? name : `_${name}`;
}
const attribute = (s) => xmlEscape(s).replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');

export default function buildXml(data) {
  const { options: { cover, dateFormat }, info } = data;
  const { columns, rows } = single(data);
  const names = uniqueNames(columns.map((c) => elementName(c.label))).map((n) => n.replace(/ \((\d+)\)$/, '_$1'));
  const open = columns.map((c, i) => (names[i] === c.label ? names[i] : `${names[i]} label="${attribute(c.label)}"`));
  const text = (value, column) => {
    if (value instanceof Date) {
      if (dateFormat !== 'iso') return dateText(value, column.type, dateFormat);
      return column.type === 'date' ? dayText(value) : isoWithOffset(value);
    }
    return typeof value === 'number' ? String(numberOf(value, column.type)) : xmlEscape(textOf(value, column, false));
  };
  // "--" is not allowed inside a comment.
  const note = cover ? `<!--\n${info.map(([k, v]) => `  ${k}: ${xmlSafe(v).replace(/-(?=-)/g, '- ').replace(/\n/g, ' ')}`).join('\n')}\n-->\n` : '';
  const body = rows.map((r) => `  <row>\n${r.map((v, i) => (v === null ? `    <${open[i]}/>` : `    <${open[i]}>${text(v, columns[i])}</${names[i]}>`)).join('\n')}\n  </row>\n`).join('');
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>\n${note}<rows>\n${body}</rows>\n`);
}
