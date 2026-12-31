/* featureos:scheduled-reports-module@1.0.8 */
// The board's pictures: SVG drawn here, turned into PNG with the bundled fonts so every program shows the same thing.
import { renderAsync } from '@resvg/resvg-js';
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';

const FONTS = path.resolve(import.meta.dirname, '..', '..', 'assets', 'fonts');
export const fontPath = (name) => path.join(FONTS, name);
const fontFiles = fs.readdirSync(FONTS).filter((f) => f.endsWith('.ttf')).map(fontPath);
export const C = {
  navy: '#002349', ink: '#0F172A', ink2: '#475569', sub: '#56657A', red: '#DC2626', redText: '#B91C1C', redFill: '#FEE2E2', amber: '#D97706', amberFill: '#FEF3C7', amberText: '#92400E', green: '#059669', greenFill: '#D1FAE5', greenText: '#065F46',
  gold: '#957C3D', goldLight: '#C1B697', blue: '#A8B9D3', light: '#CBD5E1', pale: '#E2E8F0', card: '#F3F6FA', line: '#D9E1EC', empty: '#E8ECF2', steps: ['#002349', '#1D3B5D', '#3A5573', '#586F88', '#C1B697'],
};
export const TONES = { ok: C.green, watch: C.amber, bad: C.red, slate: C.navy };
/** The same verdicts for words and figures: dark enough to read on every fill used here. */
export const TEXT_TONES = { ok: C.greenText, watch: C.amberText, bad: C.redText, slate: C.navy };

const ruler = new PDFDocument({ autoFirstPage: false });
ruler.registerFont('r', fontPath('DejaVuSans.ttf')); ruler.registerFont('b', fontPath('DejaVuSans-Bold.ttf'));
// Measured with the wide Latin font, which is never narrower than the fallback scripts by much; the margin covers the rest.
const width = (s, size, bold) => ruler.font(bold ? 'b' : 'r').fontSize(size).widthOfString(s);
export function fit(text, max, size, bold) {
  const s = String(text);
  if (width(s, size, bold) <= max) return s;
  const chars = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);
  while (chars.length && width(`${chars.join('').trimEnd()}…`, size, bold) > max) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
// DejaVu runs wider than the design's font, so sizes are a touch smaller to keep the same proportions.
const text = (x, y, s, { size = 10.5, color = C.ink2, bold, anchor = 'start', max } = {}) => { const z = size * 0.92; return `<text x="${x}" y="${y}" font-family="DejaVu Sans" font-size="${z}"${bold ? ' font-weight="700"' : ''} fill="${color}" text-anchor="${anchor}">${esc(max ? fit(s, max, z, bold) : s)}</text>`; };
const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" fill="${fill}"${more}/>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const frame = (title, sub, body) => svg(414, 300, `${rect(0.5, 0.5, 413, 299, '#ffffff', ` stroke="${C.line}"`)}${text(16, 29, title, { size: 14, color: C.navy, bold: true, max: 382 })}${text(16, 46, sub, { color: C.sub, max: 382 })}${body}`);
const share = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export const tile = (t) => svg(204, 112, `${rect(0.5, 0.5, 203, 111, C.card, ` stroke="${C.line}"`)}${rect(0, 0, 4, 112, TONES[t.tone])}${text(17, 23, t.label.toUpperCase(), { size: 10, bold: true, max: 178 })}${text(17, 57, t.figure, { size: 27, bold: true, color: TEXT_TONES[t.tone], max: 178 })}${text(17, 78, t.line1, { max: 178 })}${text(17, 98, t.line2, { size: 10, color: t.warn ? C.redText : C.sub, max: 178 })}`);

/** parts: [{ label, n, color }] with an optional extra legend line that is not a slice. */
export function donut({ title, sub, parts, centre, word, extra }) {
  const [cx, cy, R, r] = [110, 172, 90, 62]; const all = parts.reduce((s, p) => s + p.n, 0);
  let at = -Math.PI / 2; let body = '';
  const on = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
  if (!all) body = `<circle cx="${cx}" cy="${cy}" r="76" fill="none" stroke="${C.pale}" stroke-width="28"/>`;
  for (const p of parts.filter((x) => x.n)) {
    if (p.n === all) { body += `<circle cx="${cx}" cy="${cy}" r="76" fill="none" stroke="${p.color}" stroke-width="28"/>`; break; }
    const end = at + (p.n / all) * 2 * Math.PI; const big = end - at > Math.PI ? 1 : 0;
    body += `<path d="M${on(R, at)} A${R} ${R} 0 ${big} 1 ${on(R, end)} L${on(r, end)} A${r} ${r} 0 ${big} 0 ${on(r, at)} Z" fill="${p.color}" stroke="#ffffff" stroke-width="1.5"/>`;
    at = end;
  }
  body += text(cx, cy + 6, centre, { size: 26, bold: true, color: C.navy, anchor: 'middle' }) + text(cx, cy + 24, word, { anchor: 'middle' });
  [...parts, ...(extra ? [{ ...extra, line: true }] : [])].forEach((p, i) => {
    const y = 106 + i * 40;
    body += rect(218, y - 9, 10, 10, p.color, ' rx="2"') + text(235, y, p.label, { size: 11, color: p.line && p.n ? C.redText : C.ink, max: 165 }) + text(235, y + 15, all ? `${p.n.toLocaleString('en-IN')} · ${share(p.n, all)}%` : '0', { color: p.line && p.n ? C.redText : C.sub });
  });
  return frame(title, sub, body);
}
export function funnel({ title, sub, steps, drop }) {
  let body = ''; const first = steps[0]?.n ?? 0;
  steps.forEach((s, i) => {
    const y = 80 + i * 40; const color = i === steps.length - 1 ? C.goldLight : C.steps[i];
    body += text(16, y + 15, s.label, { size: 11, color: C.ink, max: 100 }) + rect(122, y, 158, 21, C.card) + rect(122, y, first ? (158 * s.n) / first : 0, 21, color) + text(288, y + 15, s.n.toLocaleString('en-IN'), { size: 12, bold: true, color: C.navy }) + text(332, y + 15, first ? `${share(s.n, first)}%` : '—', { color: C.sub });
    if (drop?.at === i) body += `<path d="M385 ${y - 16} v16 m-5 -6 l5 6 l5 -6" stroke="${C.red}" stroke-width="2" fill="none"/>`;
  });
  return frame(title, sub, body + (drop ? text(16, 280, drop.text, { size: 11, bold: true, color: C.redText, max: 382 }) : ''));
}
/** rows: [{ label, a, b, right }] where a and b are 0-1 or null. */
export function groupBars({ title, sub, rows, a, b, noA, noB, rightLabel, target, none }) {
  if (!rows.length) return frame(title, sub, text(207, 160, none, { anchor: 'middle', color: C.sub, max: 380 }));
  let body = rect(126, 58, 9, 9, C.navy) + text(139, 66, a, { size: 9.5 }) + (b ? rect(228, 58, 9, 9, C.gold) + text(241, 66, b, { size: 9.5, max: 88 }) : '') + (rightLabel ? text(400, 66, rightLabel, { size: 9.5, anchor: 'end' }) : '');
  const step = Math.min(38, 200 / rows.length);
  rows.forEach((r, i) => {
    const y = 78 + i * step;
    body += text(16, y + 15, r.label, { size: 10.5, color: C.ink, max: 104 });
    [[r.a, C.navy, noA], ...(b ? [[r.b, C.gold, noB]] : [])].forEach(([v, color, no], k) => {
      const yy = y + (b ? k * 13 : 5);
      body += v === null ? text(128, yy + 9, no, { size: 9, color: C.sub }) : rect(126, yy, Math.max(1, 230 * v), 11, color) + (v > 0.72 ? text(126 + 230 * v - 5, yy + 9, `${Math.round(v * 100)}%`, { size: 9, bold: true, color: color === C.gold ? '#000000' : '#ffffff', anchor: 'end' }) : text(126 + 230 * v + 4, yy + 9, `${Math.round(v * 100)}%`, { size: 9, color: C.ink2 }));
    });
    if (r.right !== undefined) body += text(400, y + 15, String(r.right), { size: 11, bold: true, color: r.right > 0 ? C.redText : C.sub, anchor: 'end' });
  });
  if (target) body += `<line x1="328" x2="328" y1="72" y2="${78 + rows.length * step}" stroke="${C.green}" stroke-dasharray="4 3"/>` + text(328, 290, 'Target 88%', { size: 9.5, color: C.greenText, anchor: 'middle' });
  return frame(title, sub, body);
}
/** rows: [{ label, n, show, color? }], one bar each. */
export function amountBars({ title, sub, rows }) {
  const max = Math.max(...rows.map((r) => r.n), 1); const step = Math.min(34, 220 / rows.length);
  return frame(title, sub, rows.map((r, i) => { const y = 66 + i * step; return text(16, y + 14, r.label, { size: 10.5, color: C.ink, max: 124 }) + rect(150, y + 2, 160, 16, C.card) + rect(150, y + 2, (160 * r.n) / max, 16, r.color ?? C.navy) + text(400, y + 14, r.show, { size: 10.5, bold: true, color: C.navy, anchor: 'end', max: 84 }); }).join(''));
}
const nice = (max) => { for (const s of [4, 8, 12, 20, 40, 60, 100, 200, 400, 1000, 2000, 4000, 10_000, 20_000, 40_000]) if (max <= s) return s; return Math.ceil(max / 4000) * 4000; };
/** weeks: [{ label, bars: [n, n], lines: [0-1|null, ...] }] */
export function weekly({ title, sub, weeks, bars, lines = [], colors = [C.blue, C.gold] }) {
  const [x0, x1, y0, y1] = [40, 370, 62, 246]; const max = nice(Math.max(1, ...weeks.flatMap((w) => w.bars))); const slot = (x1 - x0) / weeks.length;
  let body = '';
  for (let i = 0; i <= 4; i += 1) { const y = y1 - ((y1 - y0) * i) / 4; body += `<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="${C.pale}"/>` + text(x0 - 5, y + 3, String((max * i) / 4), { size: 9, color: C.sub, anchor: 'end' }) + (lines.length ? text(x1 + 5, y + 3, `${i * 25}%`, { size: 9, color: C.sub }) : ''); }
  weeks.forEach((w, i) => {
    const c = x0 + slot * (i + 0.5); w.bars.forEach((n, k) => { const h = ((y1 - y0) * n) / max; body += rect(c - 14 + k * 14, y1 - h, 13, h, colors[k]); });
    body += text(c, y1 + 14, w.label, { size: 8.5, color: C.sub, anchor: 'middle' });
  });
  const LINE = [C.navy, C.green];
  lines.forEach((name, k) => {
    const pts = weeks.map((w, i) => (w.lines[k] === null ? null : `${(x0 + slot * (i + 0.5)).toFixed(1)},${(y1 - (y1 - y0) * w.lines[k]).toFixed(1)}`)).filter(Boolean);
    if (pts.length) body += `<polyline points="${pts.join(' ')}" fill="none" stroke="${LINE[k]}" stroke-width="2"/>${pts.map((p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="2.5" fill="${LINE[k]}"/>`).join('')}`;
  });
  let x = 16;
  const last = weeks.at(-1);
  for (const [name, color] of [...bars.map((b, k) => [b, colors[k]]), ...lines.map((l, k) => [`${last.lines[k] === null ? '—' : `${Math.round(last.lines[k] * 100)}%`} ${l}`, LINE[k]])]) { body += rect(x, 274, 9, 9, color) + text(x + 13, 282, name, { size: 9.5 }); x += 24 + width(name, 9.5 * 0.92); }
  return frame(title, sub, body);
}
/** rows: [{ label, bars: [n, n?] }] */
export function buckets({ title, sub, rows, series }) {
  const colors = [C.red, C.amber]; const max = Math.max(1, ...rows.flatMap((r) => r.bars)); let body = `<line x1="24" x2="390" y1="246" y2="246" stroke="${C.light}"/>`;
  rows.forEach((r, i) => {
    const c = 24 + 91.5 * (i + 0.5);
    r.bars.forEach((n, k) => { const h = (150 * n) / max; const x = c - (r.bars.length * 32) / 2 + k * 32 + 2; body += rect(x, 246 - h, 28, h, colors[k]) + text(x + 14, 240 - h, n.toLocaleString('en-IN'), { size: 11, bold: n > 0, color: n ? [C.redText, C.amberText][k] : C.sub, anchor: 'middle' }); });
    body += text(c, 262, r.label, { size: 10, anchor: 'middle' });
  });
  let x = 16; series.forEach((s, k) => { body += rect(x, 276, 9, 9, colors[k]) + text(x + 13, 284, s, { size: 9.5 }); x += 26 + width(s, 9); });
  return frame(title, sub, body);
}
/** rows: [{ label, parts: [n...], late }], one stacked bar per type. */
export function stacked({ title, sub, rows, legend }) {
  const colors = [C.green, C.blue, C.amber, C.pale]; const max = Math.max(1, ...rows.map((r) => r.parts.reduce((s, n) => s + n, 0))); let body = '';
  rows.forEach((r, i) => {
    const y = 80 + i * 44; let x = 166; body += text(16, y + 16, r.label, { size: 11, color: C.ink, max: 140 }) + (r.parts.some(Boolean) ? '' : text(166, y + 16, 'none yet', { size: 10, color: C.sub }));
    r.parts.forEach((n, k) => { const w = (160 * n) / max; body += rect(x, y, w, 22, colors[k]) + (w > 18 ? text(x + w / 2, y + 15, String(n), { size: 10, bold: true, color: C.ink, anchor: 'middle' }) : ''); x += w; });
    body += text(400, y + 15, `${r.late} overdue`, { size: 10, bold: r.late > 0, color: r.late ? C.redText : C.sub, anchor: 'end' });
  });
  legend.forEach((l, k) => { const x = 16 + (k % 2) * 196; const y = 250 + Math.floor(k / 2) * 20; body += rect(x, y, 10, 10, colors[k]) + text(x + 15, y + 9, l, { size: 10, max: 175 }); });
  return frame(title, sub, body);
}

/** Twice the size it is shown at. Returns null when it cannot be drawn, and the caller writes the figures as cells. */
export async function toPng(source) {
  try {
    const w = Number(/width="(\d+)"/.exec(source)[1]);
    const image = await renderAsync(source, { fitTo: { mode: 'width', value: w * 2 }, font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } });
    return Buffer.from(image.asPng());
  } catch (err) {
    console.error('Report picture could not be drawn:', err.message);
    return null;
  }
}
