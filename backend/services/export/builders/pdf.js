// featureos:export-anywhere@1.0.1
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { currencyAt } from '../table.js';
import { alignRight, dateText, displayText, ZONE } from '../values.js';

const FONTS = path.resolve(import.meta.dirname, '..', '..', '..', 'assets', 'fonts');
// DejaVu Sans covers Latin, Greek, Cyrillic and the rupee sign. Each Indian script has its own font, used run by run.
const SCRIPTS = [
  [/\p{Script=Devanagari}/u, 'devanagari'], [/\p{Script=Gujarati}/u, 'gujarati'], [/\p{Script=Bengali}/u, 'bengali'], [/\p{Script=Gurmukhi}/u, 'gurmukhi'],
  [/\p{Script=Tamil}/u, 'tamil'], [/\p{Script=Telugu}/u, 'telugu'], [/\p{Script=Kannada}/u, 'kannada'], [/\p{Script=Malayalam}/u, 'malayalam'],
];
const INDIC = /[\u0900-\u0d7f]/;
const SHARED = /[\u200c\u200d\u0964\u0965]/; // joiners and dandas belong to the script around them
const INK = '#1f2733'; const MUTED = '#5a6472'; const LINE = '#d3d8e0'; const FILL = '#f0f2f5';
const MARGIN = 36; const PAD = 4; const FOOTER = 26;
const PAPER = { portrait: 595.28, landscape: 841.89 };
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** Measures and draws text. Word widths repeat constantly in a table, so they are remembered. */
function typesetter(doc) {
  const cache = new Map();
  const runs = (text, base) => {
    if (!INDIC.test(text)) return [{ font: base, text }];
    const out = [];
    for (const char of text) {
      const last = out.at(-1);
      const font = SHARED.test(char) && last ? last.font : SCRIPTS.find(([re]) => re.test(char))?.[1] ?? base;
      if (last?.font === font) last.text += char; else out.push({ font, text: char });
    }
    return out;
  };
  // Widths are kept at 1000 units, so one entry serves every font size.
  const unit = (text, base) => {
    const key = `${base}${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      w = runs(text, base).reduce((sum, r) => sum + doc.font(r.font).fontSize(1000).widthOfString(r.text), 0);
      if (cache.size > 50_000) cache.clear();
      cache.set(key, w);
    }
    return w;
  };
  const measure = (text, base, size) => text.split(/( )/).reduce((sum, part) => sum + (part ? unit(part, base) : 0), 0) * size / 1000;
  const breakWord = (word, base, size, width) => {
    const parts = [''];
    for (const { segment } of graphemes.segment(word)) {
      if (parts.at(-1) && measure(parts.at(-1) + segment, base, size) > width) parts.push(segment); else parts[parts.length - 1] += segment;
    }
    return parts;
  };
  const wrap = (text, base, size, width) => text.replace(/\t/g, '    ').split(/\r\n|\r|\n/).flatMap((paragraph) => {
    if (measure(paragraph, base, size) <= width) return [paragraph];
    const lines = [];
    for (const word of paragraph.split(' ')) {
      const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measure(joined, base, size) <= width) lines[lines.length - 1] = joined;
      else lines.push(...(measure(word, base, size) <= width ? [word] : breakWord(word, base, size, width)));
    }
    return lines;
  });
  const draw = (text, { x, y, width, base = 'sans', size, color = INK, right = false }) => {
    if (!text) return;
    const list = runs(text, base);
    let cursor = right ? x + width - measure(text, base, size) : x;
    for (const run of list) {
      doc.font(run.font).fontSize(size).fillColor(color).text(run.text, cursor, y + size, { lineBreak: false, baseline: 'alphabetic' });
      if (list.length > 1) cursor += measure(run.text, run.font === base ? base : run.font, size);
    }
  };
  return { measure, wrap, draw };
}

/** Column widths: as wide as the content asks for, shared out fairly when the page is too narrow. */
function layout(type, table, texts, orientation) {
  const need = table.columns.map((c, i) => {
    let widest = type.measure(c.label, 'bold', 8); let word = widest;
    for (const row of texts.slice(0, 2000)) {
      if (!row[i]) continue;
      for (const line of row[i].split('\n')) widest = Math.max(widest, type.measure(line, 'sans', 8));
      if (alignRight(c.type)) word = widest; else for (const w of row[i].split(/\s+/)) word = Math.max(word, type.measure(w, 'sans', 8));
    }
    return { natural: Math.min(widest, 230) + PAD * 2 + 1, least: Math.min(word, 130) + PAD * 2 + 1 };
  });
  const sum = (k) => need.reduce((s, n) => s + n[k], 0);
  const landscape = orientation === 'landscape' || (orientation === 'auto' && sum('natural') > PAPER.portrait - MARGIN * 2);
  const room = PAPER[landscape ? 'landscape' : 'portrait'] - MARGIN * 2;
  // Very wide tables get smaller type first; after that long words break inside their cell.
  const size = Math.max(5, Math.min(8, Math.floor((8 * room / sum('least')) * 4) / 4));
  const scale = size / 8;
  const least = need.map((n) => n.least * scale); const natural = need.map((n) => n.natural * scale);
  const [leastSum, naturalSum] = [least, natural].map((l) => l.reduce((a, b) => a + b, 0));
  let widths;
  if (leastSum >= room) widths = least.map((w) => (w * room) / leastSum);
  else if (naturalSum > room) widths = least.map((w, i) => w + ((natural[i] - w) * (room - leastSum)) / (naturalSum - leastSum));
  else widths = natural;
  return { landscape, size, widths };
}

export default async function buildPdf(data) {
  const { name, info, tables, generatedAt, by, multi, options: { cover, dateFormat, orientation } } = data;
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, bufferPages: true, lang: 'en', info: { Title: name, Author: by, CreationDate: generatedAt } });
  const chunks = [];
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.registerFont('sans', path.join(FONTS, 'DejaVuSans.ttf')); doc.registerFont('bold', path.join(FONTS, 'DejaVuSans-Bold.ttf'));
  for (const [, script] of SCRIPTS) doc.registerFont(script, path.join(FONTS, `NotoSerif-${script}-Bold.ttf`));
  const type = typesetter(doc);

  const prepared = tables.map((table) => {
    const texts = table.rows.map((r, i) => r.map((v, c) => displayText(v, table.columns[c], { dateFormat, currency: table.columns[c].type === 'money' ? currencyAt(table, i) : null })));
    return { table, texts, ...layout(type, table, texts, orientation) };
  });
  const summary = info.filter(([k]) => ['Filters', 'Date range', 'Sort', 'Rows'].includes(k)).map(([k, v]) => `${k}: ${v.replace(/\s+/g, ' ')}`).join('  |  ');
  const stamp = `Exported by ${by} on ${dateText(generatedAt, 'datetime', dateFormat)} (${ZONE.name})`;
  let y = 0; let W = 0; let bottom = 0;

  const page = (landscape) => {
    doc.addPage({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 0 });
    W = doc.page.width - MARGIN * 2; bottom = doc.page.height - MARGIN - FOOTER; y = MARGIN;
    for (const line of type.wrap(name, 'bold', 13, W)) { type.draw(line, { x: MARGIN, y, base: 'bold', size: 13 }); y += 17; }
    if (cover) {
      const lines = type.wrap(summary, 'sans', 7.5, W);
      // The first page always has the summary in full; a very long one must not fill every page.
      const shown = lines.length <= 4 ? lines : ['The full filter summary is on page 1.'];
      for (const line of shown) { type.draw(line, { x: MARGIN, y, size: 7.5, color: MUTED }); y += 10; }
    }
    y += 6;
  };
  const infoBlock = () => {
    const labelWidth = Math.max(...info.map(([k]) => type.measure(k, 'bold', 8))) + 14;
    for (const [label, value] of info) {
      type.wrap(value, 'sans', 8, W - labelWidth).forEach((line, i) => {
        if (y + 12 > bottom) page(doc.page.width > doc.page.height);
        if (!i) type.draw(label, { x: MARGIN, y, base: 'bold', size: 8 });
        type.draw(line, { x: MARGIN + labelWidth, y, size: 8 });
        y += 12;
      });
    }
    y += 10;
  };

  prepared.forEach(({ table, texts, landscape, size, widths }, index) => {
    const height = size * 1.35; const total = widths.reduce((a, b) => a + b, 0);
    const edges = widths.reduce((list, w) => [...list, list.at(-1) + w], [MARGIN]);
    const wrapped = (texts2, base) => texts2.map((t, i) => (t ? type.wrap(t, base, size, widths[i] - PAD * 2 + 0.01) : []));
    const strip = (cells, base, from, count) => cells.forEach((lines, i) => {
      for (let l = 0; l < count; l += 1) type.draw(lines[from + l], { x: edges[i] + PAD, y: y + PAD - 1 + l * height, width: widths[i] - PAD * 2, base, size, right: alignRight(table.columns[i].type) });
    });
    const head = wrapped(table.columns.map((c) => c.label), 'bold');
    const headLines = Math.max(...head.map((l) => l.length));
    const header = () => {
      const h = headLines * height + PAD * 2;
      doc.rect(MARGIN, y, total, h).fill(FILL);
      strip(head, 'bold', 0, headLines);
      y += h;
      doc.moveTo(MARGIN, y).lineTo(MARGIN + total, y).lineWidth(0.8).stroke(MUTED);
    };
    const caption = () => { if (multi) { type.draw(table.name, { x: MARGIN, y, base: 'bold', size: 10 }); y += 17; } };
    const startSpace = headLines * height + PAD * 2 + height * 3 + 20;
    if (!doc.page || landscape !== doc.page.width > doc.page.height || y + startSpace > bottom) page(landscape);
    if (!index && cover) { infoBlock(); if (y + startSpace > bottom) page(landscape); }
    caption(); header();
    if (!texts.length) { type.draw('No rows', { x: MARGIN + PAD, y: y + PAD, size, color: MUTED }); y += height + PAD * 2; }
    for (const text of texts) {
      const cells = wrapped(text, 'sans');
      const lines = Math.max(1, ...cells.map((c) => c.length));
      let from = 0;
      while (from < lines) {
        const fits = Math.floor((bottom - y - PAD * 2) / height);
        const left = lines - from;
        const body = Math.floor((bottom - MARGIN - 80 - PAD * 2) / height);
        // A row moves to the next page whole, unless it is taller than a page by itself.
        if (fits < 1 || (fits < left && left <= body)) { page(landscape); caption(); header(); continue; }
        const count = Math.min(fits, left);
        strip(cells, 'sans', from, count);
        from += count;
        y += count * height + PAD * 2;
        doc.moveTo(MARGIN, y).lineTo(MARGIN + total, y).lineWidth(0.4).stroke(LINE);
      }
    }
    y += 18;
  });

  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i += 1) {
    doc.switchToPage(i);
    const at = doc.page.height - MARGIN - 8; const width = doc.page.width - MARGIN * 2;
    const number = `Page ${i + 1} of ${count}`; const numberWidth = type.measure(number, 'sans', 7.5);
    type.wrap(stamp, 'sans', 7.5, width - numberWidth - 20).slice(0, 2).forEach((line, l) => type.draw(line, { x: MARGIN, y: at + l * 9 - 6, size: 7.5, color: MUTED }));
    type.draw(number, { x: MARGIN, y: at - 6, width, size: 7.5, color: MUTED, right: true });
  }
  doc.end();
  return done;
}
