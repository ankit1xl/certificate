// featureos:export-anywhere@1.0.1
import { withCurrencies } from '../table.js';
import { alignRight, displayText } from '../values.js';

/** Escapes everything Markdown would act on, so the rendered cell reads exactly like the stored value. */
const escape = (s) => s.replace(/[\\`*[\]~|]/g, '\\$&').replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
  .replace(/&(?=#?\w+;)/g, '&amp;').replace(/</g, '&lt;').replace(/\r\n|\r|\n/g, '<br>');
const width = (s) => [...s].length;

function tableText({ columns, rows }, dateFormat) {
  const right = columns.map((c) => alignRight(c.type));
  const lines = [columns.map((c) => escape(c.label)), ...rows.map((r) => r.map((v, i) => escape(displayText(v, columns[i], { dateFormat }))))];
  const widths = columns.map((_, i) => lines.reduce((w, l) => Math.max(w, width(l[i])), 3));
  const pad = (s, i) => { const gap = ' '.repeat(widths[i] - width(s)); return right[i] ? gap + s : s + gap; };
  const [head, ...body] = lines.map((l) => `| ${l.map(pad).join(' | ')} |`);
  return [head, `| ${widths.map((w, i) => (right[i] ? `${'-'.repeat(w - 1)}:` : `:${'-'.repeat(w - 1)}`)).join(' | ')} |`, ...body].join('\n');
}
export default function buildMarkdown(data) {
  const { name, info, multi, options: { cover, dateFormat } } = data;
  const tables = withCurrencies(data.tables);
  const parts = [];
  if (cover) parts.push(`# ${escape(name)}`, info.map(([k, v]) => `- **${escape(k)}:** ${escape(v)}`).join('\n'));
  for (const t of tables) parts.push(...(multi ? [`## ${escape(t.name)}`] : []), tableText(t, dateFormat));
  return Buffer.from(`${parts.join('\n\n')}\n`);
}
