import path from 'node:path';

// The PDF's built-in fonts only cover Western letters. Names in other scripts switch to an embedded font, run by run.
// They are stored as TTF because PDFKit cannot embed WOFF2 correctly.
const fontFile = (name) => path.resolve(import.meta.dirname, '..', 'assets', 'fonts', `${name}-Bold.ttf`);
const SCRIPTS = [
  [/\p{Script=Devanagari}/u, 'devanagari'], [/\p{Script=Gujarati}/u, 'gujarati'], [/\p{Script=Bengali}/u, 'bengali'], [/\p{Script=Gurmukhi}/u, 'gurmukhi'],
  [/\p{Script=Tamil}/u, 'tamil'], [/\p{Script=Telugu}/u, 'telugu'], [/\p{Script=Kannada}/u, 'kannada'], [/\p{Script=Malayalam}/u, 'malayalam'],
];
const WESTERN = /[\u0020-\u007e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/;
const JOINERS = /[\u200c\u200d\u0964\u0965]/; // belong to whatever script surrounds them

function fontFor(char, base) {
  if (WESTERN.test(char)) return base;
  const script = SCRIPTS.find(([re]) => re.test(char));
  return script ? fontFile(`NotoSerif-${script[1]}`) : fontFile('DejaVuSerif');
}
function toRuns(text, base) {
  const runs = [];
  for (const char of text.normalize('NFC')) {
    const last = runs.at(-1);
    const font = JOINERS.test(char) && last ? last.font : fontFor(char, base);
    if (last?.font === font) last.text += char; else runs.push({ font, text: char });
  }
  return runs;
}
const measure = (doc, text, base, size) => toRuns(text, base).map((r) => ({ ...r, width: doc.font(r.font).fontSize(size).widthOfString(r.text) }));
const total = (runs) => runs.reduce((s, r) => s + r.width, 0);

function wrap(doc, text, base, size, width) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && total(measure(doc, joined, base, size)) <= width) lines[lines.length - 1] = joined; else lines.push(word);
  }
  return lines;
}

/** Sets text in a box, shrinking it until it fits within maxLines. y is the top of the first line at full size. */
export function drawFitted(doc, text, { font, size, min = Math.min(7, size), x, y, width, color, align = 'center', maxLines = 1 }) {
  let s = size;
  let lines = wrap(doc, text, font, s, width);
  const fits = () => lines.length <= maxLines && lines.every((l) => total(measure(doc, l, font, s)) <= width);
  while (s > min && !fits()) { s -= 0.5; lines = wrap(doc, text, font, s, width); }
  const lineHeight = s * 1.3;
  lines.forEach((line, i) => {
    const runs = measure(doc, line, font, s);
    let cursor = x + (width - total(runs)) * { left: 0, center: 0.5, right: 1 }[align];
    for (const run of runs) {
      doc.font(run.font).fontSize(s).fillColor(color).text(run.text, cursor, y + size * 0.8 + i * lineHeight, { lineBreak: false, baseline: 'alphabetic' });
      cursor += run.width;
    }
  });
}
