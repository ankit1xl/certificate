/* featureos:scheduled-reports-module@1.0.8 */
import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { fontPath } from './charts.js';
import { tileGroups } from './email.js';
import { dateLabel, stamp } from './schedule.js';
import { number, pct, rupees } from './words.js';

const K = { band: '#163e6e', brand: '#1d4e89', soft: '#e4edf7', ink: '#1b2733', mut: '#52616f', line: '#d5dce3', stripe: '#f4f6f8', ok: '#17633a', alert: '#a92525' };
const M = 40; const TOP = 64; const BOTTOM = 46;
// DejaVu has the rupee sign and Latin, Greek and Cyrillic. Indian scripts each have their own bundled font.
const SCRIPTS = [['Devanagari', 'devanagari'], ['Gujarati', 'gujarati'], ['Bengali', 'bengali'], ['Gurmukhi', 'gurmukhi'], ['Tamil', 'tamil'], ['Telugu', 'telugu'], ['Kannada', 'kannada'], ['Malayalam', 'malayalam']].map(([s, f]) => [new RegExp(`\\p{Script=${s}}`, 'u'), f]);
const INDIC = /[\u0900-\u0d7f]/;
const buffers = new Map();
const font = (name) => { if (!buffers.has(name)) buffers.set(name, fs.readFileSync(fontPath(name))); return buffers.get(name); };

/** Text with mixed scripts, wrapped to a width. PDFKit alone would print empty boxes for names outside the main font. */
function writer(doc) {
  doc.registerFont('r', font('DejaVuSans.ttf')); doc.registerFont('b', font('DejaVuSans-Bold.ttf'));
  const known = new Set(); const widths = new Map();
  const runs = (word, base) => {
    if (!INDIC.test(word)) return [{ f: base, t: word }];
    const out = [];
    for (const ch of word.normalize('NFC')) {
      const s = SCRIPTS.find(([re]) => re.test(ch)); let f = s ? s[1] : base; const prev = out.at(-1);
      if (/[\u200c\u200d\u0964\u0965]/.test(ch) && prev) f = prev.f;
      if (f.length > 1 && !known.has(f)) { doc.registerFont(f, font(`NotoSerif-${f}-Bold.ttf`)); known.add(f); }
      if (prev?.f === f) prev.t += ch; else out.push({ f, t: ch });
    }
    return out;
  };
  const wide = (s, base, size) => { const k = `${base}${size}|${s}`; if (!widths.has(k)) widths.set(k, runs(s, base).reduce((n, r) => n + doc.font(r.f).fontSize(size).widthOfString(r.t), 0)); return widths.get(k); };
  const wrap = (text, width, { size = 8.5, bold } = {}) => {
    const base = bold ? 'b' : 'r'; const out = [];
    for (const line of String(text ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').split('\n')) {
      let cur = '';
      for (let word of line.split(' ')) {
        while (wide(word, base, size) > width && word.length > 1) { // a long file name or address breaks inside
          let n = word.length; while (n > 1 && wide(word.slice(0, n), base, size) > width) n -= 1;
          if (cur) { out.push(cur); cur = ''; }
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        const joined = cur ? `${cur} ${word}` : word;
        if (cur && wide(joined, base, size) > width) { out.push(cur); cur = word; } else cur = joined;
      }
      out.push(cur);
    }
    return out;
  };
  const draw = (list, x, y, width, { size = 8.5, bold, color = K.ink, align = 'left', gap = 1.4 } = {}) => {
    const base = bold ? 'b' : 'r';
    list.forEach((line, i) => {
      if (!line) return;
      const w = wide(line, base, size); let at = align === 'right' ? x + width - w : align === 'center' ? x + (width - w) / 2 : x;
      for (const r of runs(line, base)) { doc.font(r.f).fontSize(size).fillColor(color).text(r.t, at, y + i * size * gap + size, { lineBreak: false, baseline: 'alphabetic' }); at += doc.widthOfString(r.t); }
    });
    return list.length * size * gap;
  };
  return { wrap, draw, wide, text: (t, x, y, width, o) => draw(wrap(t, width, o), x, y, width, o), height: (t, width, { size = 8.5, gap = 1.4, ...o } = {}) => wrap(t, width, { size, ...o }).length * size * gap };
}

export async function buildPdf(model, groups) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, bufferPages: true, lang: 'en', displayTitle: true, info: { Title: model.subject, Author: model.product, Subject: `${model.covers}, ${model.period.label}`, CreationDate: model.madeAt } });
  const chunks = []; const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  const t = writer(doc); const W = doc.page.width - M * 2; const floor = doc.page.height - BOTTOM; let y = TOP;
  const fresh = () => { doc.addPage(); y = TOP; }; const room = (h) => { if (y + h > floor) fresh(); };
  const say = (text, o = {}) => { const list = t.wrap(text, W, o); room(Math.min(list.length * (o.size ?? 8.5) * 1.4, 200)); y += t.draw(list, M, y, W, o) + (o.after ?? 4); };
  const heading = (text, size, keep = 60) => { room(keep); y += t.text(text, M, y, W, { size, bold: true, color: K.band }) + 3; };
  const defs = (rows, labelWidth = 150) => { for (const [k, v] of rows) { const h = Math.max(t.height(v, W - labelWidth - 12), t.height(k, labelWidth - 8, { bold: true })) + 5; room(h); t.text(k, M, y, labelWidth - 8, { bold: true, color: K.mut }); t.text(v, M + labelWidth, y, W - labelWidth - 12); y += h; } y += 4; };

  const show = (v, type) => { if (v === null || v === undefined || v === '') return '—'; if (type === 'money') return rupees(v); if (type === 'amount') return number(v / 100); if (type === 'percent') return pct(v); if (type === 'date') return dateLabel(v, model.tz); if (type === 'datetime') return stamp(v, model.tz); return typeof v === 'number' ? number(v) : String(v); };
  const RIGHT = new Set(['number', 'money', 'amount', 'percent']);
  function grid(table, empty) {
    // Paper is narrow: with rupees only, the currency columns repeat the same facts and are left to the workbook.
    const rupeesOnly = table.rows.every((r) => !r.currency || r.currency === 'INR'); const has = (k) => table.columns.some((c) => c.key === k);
    const columns = table.columns.filter((c) => !(rupeesOnly && ['currency', 'amount', 'rate', 'note'].includes(c.key)) && !(c.key === 'days' && has('waited')));
    heading(`${table.title}${table.total > table.rows.length ? ` (first ${table.rows.length} of ${number(table.total)}; set by the report's row limit)` : ''}`, 10, 70);
    if (!table.rows.length) { say(empty, { color: K.mut, after: 8 }); return columns; }
    const o = { size: 7.5 }; const cells = table.rows.map((r) => columns.map((c) => show(r[c.key], c.type)));
    const need = columns.map((c, i) => { const all = [[c.label, true], ...cells.map((r) => [r[i], false])]; const words = all.flatMap(([s, b]) => s.split(/\s/).map((w) => t.wide(w, b ? 'b' : 'r', 7.5))); const full = Math.max(...all.map(([s, b]) => t.wide(s, b ? 'b' : 'r', 7.5))); const min = Math.min(110, Math.max(...words)) + 11; return { min, full: Math.max(min, Math.min(230, full + 11)) }; });
    const mins = need.reduce((s, n) => s + n.min, 0); const full = need.reduce((s, n) => s + n.full, 0); const spare = Math.max(0, W - mins); const want = full - mins;
    const w = full <= W ? need.map((n) => n.full * Math.min(W / full, 1.35)) : mins >= W ? need.map((n) => (n.min * W) / mins) : need.map((n) => n.min + (want ? (spare * (n.full - n.min)) / want : 0)); const span = w.reduce((s, n) => s + n, 0);
    const row = (values, opt, bg, wrapped = values.map((v, i) => t.wrap(v, w[i] - 10, opt))) => { const h = Math.max(...wrapped.map((l) => l.length)) * 7.5 * 1.4 + 8; return { h, paint: () => { if (bg) doc.rect(M, y, span, h).fill(bg); let x = M; wrapped.forEach((l, i) => { t.draw(l, x + 5, y + 4, w[i] - 10, { ...opt, align: RIGHT.has(columns[i].type) ? 'right' : 'left' }); x += w[i]; }); doc.moveTo(M, y + h).lineTo(M + span, y + h).lineWidth(0.5).stroke(K.line); y += h; } }; };
    const head = row(columns.map((c) => c.label), { ...o, bold: true, color: '#ffffff' }, K.band); room(head.h + 30); head.paint();
    cells.forEach((values, i) => { const line = row(values, o, i % 2 ? K.stripe : null); if (y + line.h > floor) { fresh(); head.paint(); } line.paint(); });
    y += 8;
    return columns;
  }

  // Page one: the summary.
  y += t.text(model.name, M, y, W, { size: 20, bold: true, color: K.band }) + 2;
  say(`${model.period.label} · Made ${model.madeLabel}`, { size: 9.5, color: K.mut, after: 2 }); say(`Covers: ${model.covers}`, { size: 9.5, color: K.mut, after: 8 });
  if (model.note) { const h = t.height(model.note, W - 24, { size: 9 }) + 12; room(h); doc.rect(M, y, W, h).fill(K.soft); doc.rect(M, y, 3, h).fill(K.brand); t.text(model.note, M + 12, y + 6, W - 24, { size: 9 }); y += h + 10; }
  // Six to a row, each with its group's name, so the summary stays on one page.
  const cards = tileGroups(model, groups).flatMap((g) => g.tiles.map((s) => ({ ...s, group: g.caption })));
  for (let i = 0; i < cards.length; i += 6) {
    const list = cards.slice(i, i + 6); const w = (W - 40) / 6; const inner = w - 14; const small = { size: 7 };
    const foot = (s) => (s.delta ? `${s.delta.text} ${s.delta.versus}` : '');
    const h = Math.max(...list.map((s) => 40 + t.height(s.group, inner, { size: 6.5 }) + t.height(s.label, inner, { size: 8, bold: true }) + t.height(s.meaning, inner, small) + (foot(s) ? t.height(foot(s), inner, small) : 0))); room(h + 6);
    list.forEach((s, k) => {
      const x = M + k * (w + 8); doc.rect(x, y, w, h).fill(K.soft); doc.rect(x, y, w, 3).fill(K.brand);
      let at = y + 8; let size = 16; while (size > 8 && t.wide(s.figure, 'b', size) > inner) size -= 1;
      at += t.text(s.group, x + 7, at, inner, { size: 6.5, color: K.mut }) + 1; at += t.text(s.figure, x + 7, at, inner, { size, bold: true, color: K.band }) + 1; at += t.text(s.label, x + 7, at, inner, { size: 8, bold: true, color: K.ink }) + 1; at += t.text(s.meaning, x + 7, at, inner, { ...small, color: K.mut }) + 1;
      if (foot(s)) t.text(foot(s), x + 7, at, inner, { ...small, color: s.delta.dir === 'same' ? K.mut : (s.delta.dir === 'up') === (s.bad !== 'up') ? K.ok : K.alert });
    });
    y += h + 8;
  }
  const points = model.board?.tables.find((x) => x.title === 'Key points');
  if (points) { heading('Key points', 11, 90); for (const [p] of points.rows) say(p.v, { after: 2 }); }

  for (const s of model.sections) {
    fresh(); heading(s.label, 15); say(s.sentence, { size: 9.5, after: 8 }); defs(s.lines);
    for (const table of s.tables) { const used = grid(table, s.sentence); heading('What the columns mean', 8.5, 40); defs(used.map((c) => [c.label, c.note]), 130); }
  }
  if (model.sheets.length || model.login) {
    fresh(); heading('In the Excel file', 15);
    defs([...model.sheets.map((s) => [s.label, `${s.sentence} ${s.formulas[0]}. Every row is in the ${s.label} sheet of the Excel file.`]), ...(model.login ? [['Login history', `${model.login.sentence} Every login is listed in the Login history sheet of the Excel file.`]] : [])]);
  }
  fresh(); heading('How to read this report', 15);
  defs([['Dates', `${model.period.label}, from midnight to midnight in the report's time zone. Changes compare with ${model.period.versus}.`], ['Changes', 'A percentage is shown only when the earlier figure was 10 or more. With less, a % would mislead.'], ['"—"', 'Unknown: never entered, or nothing to divide. It does not mean zero.'], ['Deleted people', 'They stay in the report under the name they had.'], ['Money', 'Only rupee orders are added up. Orders in another currency are listed without a rupee amount, because no exchange rate is kept.'], ...(model.dropped.length ? [['Left out', `${model.dropped.join(', ')}: not available any more.`]] : []), ...(model.missing ? [['Partners left out', `${number(model.missing)} chosen for this report no longer exist.`]] : [])]);

  const one = (text, width, o) => { const [first, second] = t.wrap(text, width, o); return [second ? `${first}…` : first]; };
  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i += 1) {
    doc.switchToPage(i); doc.rect(0, 0, doc.page.width, 5).fill(K.band);
    t.draw(one(`${model.product} · ${model.name}`, W * 0.65, { size: 8, bold: true }), M, 24, W * 0.66, { size: 8, bold: true, color: K.band }); t.text(model.period.label, M + W * 0.66, 24, W * 0.34, { size: 8, color: K.mut, align: 'right' });
    doc.moveTo(M, 42).lineTo(M + W, 42).lineWidth(0.6).stroke(K.line); const f = doc.page.height - 30; doc.moveTo(M, f - 6).lineTo(M + W, f - 6).lineWidth(0.6).stroke(K.line);
    t.draw(one(`Covers: ${model.covers}`, W * 0.74, { size: 7.5 }), M, f, W * 0.75, { size: 7.5, color: K.mut }); t.text(`Page ${i + 1} of ${pages}`, M + W * 0.75, f, W * 0.25, { size: 7.5, color: K.mut, align: 'right' });
  }
  doc.end();
  return { buffer: await done, pages };
}
