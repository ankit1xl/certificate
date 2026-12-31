/* featureos:export-anywhere@1.0.1 */

/** Each rule: [class, pattern]. The first pattern that matches at a position wins; anything between matches is plain text. */
const RULES = {
  json: [['key', /"(?:\\.|[^"\\])*"(?=\s*:)/], ['string', /"(?:\\.|[^"\\])*"/], ['word', /\b(?:true|false|null)\b/], ['number', /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/]],
  xml: [['note', /<!--[\s\S]*?-->|<\?[\s\S]*?\?>/], ['tag', /<\/?[\w:.-]+(?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?>/], ['word', /&[#\w]+;/]],
  sql: [['note', /--[^\n]*|\/\*[\s\S]*?\*\//], ['string', /'(?:''|[^'])*'/], ['key', /"(?:""|[^"])*"|`[^`]*`/],
    ['word', /\b(?:CREATE|TABLE|IF|NOT|EXISTS|DROP|INSERT|INTO|VALUES|NULL|TRUE|FALSE|PRIMARY|KEY|BEGIN|COMMIT|INTEGER|BIGINT|NUMERIC|DECIMAL|DOUBLE|PRECISION|BOOLEAN|TEXT|VARCHAR|DATE|TIMESTAMP|TIMESTAMPTZ|WITH|TIME|ZONE)\b/i], ['number', /-?\b\d+(?:\.\d+)?\b/]],
};
RULES.ndjson = RULES.json;

/** Splits text into lines of [class, text] pieces. A value that spans several lines keeps its tint on each of them. */
export function tint(text, language) {
  const lines = [[]];
  const add = (cls, piece) => piece.split(/\r?\n/).forEach((part, i) => { if (i) lines.push([]); if (part) lines.at(-1).push([cls, part]); });
  const rules = RULES[language];
  if (!rules) add('', text);
  else {
    const all = new RegExp(rules.map(([, r]) => `(${r.source})`).join('|'), language === 'sql' ? 'gi' : 'g');
    let at = 0;
    for (const m of text.matchAll(all)) {
      if (m.index > at) add('', text.slice(at, m.index));
      add(rules[m.slice(1).findIndex((g) => g !== undefined)][0], m[0]);
      at = m.index + m[0].length;
    }
    add('', text.slice(at));
  }
  if (lines.length > 1 && !lines.at(-1).length) lines.pop(); // the newline that ends the file is not a line of its own
  return lines;
}

const GLYPH = { ',': ',', ';': ';', '|': '|', '\t': '→' };
/** Lines of a delimited file. Only real separators are marked, not the same character inside a quoted value. */
export function delimited(text, delimiter) {
  const lines = [[]];
  let quoted = false; let piece = ''; let headerLines = null;
  const flush = () => { if (piece) lines.at(-1).push(['', piece]); piece = ''; };
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    if (c === '\r' || c === '\uFEFF') continue;
    if (c === '\n') {
      flush();
      if (!quoted) headerLines ??= lines.length;
      lines.push([]);
    } else if (c === delimiter && !quoted) { flush(); lines.at(-1).push(['sep', GLYPH[c] ?? c]); } else piece += c;
  }
  flush();
  if (lines.length > 1 && !lines.at(-1).length) lines.pop();
  return { lines, headerLines: headerLines ?? 1 };
}

/** w is the text the spreadsheet shows; v is the value behind it. */
export const cellText = (cell) => cell?.w ?? (cell?.v == null ? '' : String(cell.v));
export const columnLetter = (i) => (i >= 26 ? columnLetter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
/** "B2:C4" -> { top, left, bottom, right }, counted from 0. */
export function rangeOf(ref) {
  const [a, b = a] = ref.split(':').map((part) => {
    const [, letters, digits] = /([A-Z]+)(\d+)/.exec(part);
    return [Number(digits) - 1, [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1];
  });
  return { top: a[0], left: a[1], bottom: b[0], right: b[1] };
}

/** The Markdown our exports write, as blocks: { type: heading | table | list | text } with inline text still raw. */
export function markdownBlocks(text) {
  const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
  const blocks = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const heading = /^(#{1,6})\s+(.*)/.exec(line);
    if (!line.trim()) continue;
    if (heading) blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
    else if (line.includes('|') && /^\s*\|?[\s:|-]*-[\s:|-]*$/.test(lines[i + 1] ?? '')) {
      const align = cells(lines[i + 1]).map((c) => (c.endsWith(':') ? (c.startsWith(':') ? 'center' : 'right') : 'left'));
      const rows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].includes('|')) { rows.push(cells(lines[j])); j += 1; }
      blocks.push({ type: 'table', head: cells(line), align, rows });
      i = j - 1;
    } else if (/^\s*[-*]\s+/.test(line)) {
      const item = line.replace(/^\s*[-*]\s+/, '');
      if (blocks.at(-1)?.type === 'list') blocks.at(-1).items.push(item); else blocks.push({ type: 'list', items: [item] });
    } else blocks.push({ type: 'text', text: line });
  }
  return blocks;
}
