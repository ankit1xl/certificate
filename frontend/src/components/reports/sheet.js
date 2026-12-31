/* featureos:scheduled-reports-module@1.0.8 */

const LOCALE = 'en-IN';
const dateOf = (v) => (v instanceof Date ? v : new Date(v));

/** Shows a value the way its Excel number format does, for the formats the workbook uses. */
export function formatCell(cell) {
  if (!cell || cell.v === null || cell.v === undefined || cell.v === '') return '';
  if (cell.w !== undefined) return cell.w; // the text Excel itself would show
  const { v, t, z = '' } = cell;
  if (t === 'b' || typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (t === 'd') {
    const d = dateOf(v);
    if (Number.isNaN(d.getTime())) return String(v);
    const time = /h/i.test(z);
    // Workbook dates hold the report zone's wall clock as if it were UTC.
    return new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', ...(/[dy]/i.test(z) || !time ? { day: 'numeric', month: 'short', year: 'numeric' } : {}), ...(/ddd/i.test(z) ? { weekday: 'short' } : {}), ...(time ? { hour: 'numeric', minute: '2-digit', hour12: true } : {}) }).format(d).replace(/ (am|pm)$/, (m) => m.toUpperCase());
  }
  if (typeof v !== 'number') return String(v);
  const main = z.split(';')[0].replace(/\[\$([^\]-]*)[^\]]*\]/g, '"$1"').replace(/\[[^\]]*\]/g, '');
  const decimals = /\.(0+)/.exec(main)?.[1].length;
  const percent = main.includes('%');
  const digits = decimals ?? (z && z !== 'General' ? 0 : Number.isInteger(v) ? 0 : 2);
  const body = new Intl.NumberFormat(LOCALE, { useGrouping: !z || main.includes(','), minimumFractionDigits: decimals ?? 0, maximumFractionDigits: digits }).format(percent ? v * 100 : v);
  const affix = [...main.matchAll(/"([^"]*)"|(₹)/g)].map((m) => ({ text: m[1] ?? m[2], at: m.index }));
  const first = main.search(/[#0]/);
  return `${affix.filter((a) => a.at < first).map((a) => a.text).join('')}${body}${percent ? '%' : ''}${affix.filter((a) => a.at > first).map((a) => a.text).join('')}`;
}

const filled = (c) => c && c.v !== null && c.v !== undefined && c.v !== '';

/** Turns a sheet into drawable blocks: runs of rows, folded runs, and pictures in place of the empty rows they cover. */
export function layoutSheet(sheet, images) {
  const count = Math.max(sheet.columns?.length ?? 0, ...sheet.rows.map((r) => r?.length ?? 0), 1);
  const widths = Array.from({ length: count }, (_, i) => Math.round((sheet.columns?.[i]?.width ?? 12) * 7 + 5));
  const heights = sheet.rows.map((_, i) => sheet.rowHeights?.[i]);
  const starts = new Map();
  const covered = new Set();
  for (const { s, e } of sheet.merges ?? []) {
    starts.set(`${s.r}:${s.c}`, { cols: e.c - s.c + 1, rows: e.r - s.r + 1 });
    for (let r = s.r; r <= e.r; r += 1) for (let c = s.c; c <= e.c; c += 1) if (r !== s.r || c !== s.c) covered.add(`${r}:${c}`);
  }
  const hidden = new Set(sheet.hiddenRows ?? []);

  // Where each picture starts, as a row number, from the heights above it.
  const bands = [];
  let y = 0;
  const tops = sheet.rows.map((_, i) => { const at = y; y += heights[i] ?? 20; return at; });
  const rowAt = (px) => { const i = tops.findIndex((t) => t > px + 1); return (i < 0 ? tops.length : i) - 1; };
  for (const m of [...images].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const from = rowAt(m.y);
    const to = rowAt(m.y + m.height - 2);
    const last = bands.at(-1);
    if (last && from <= last.to) { last.images.push(m); last.to = Math.max(last.to, to); } else bands.push({ from, to, images: [m] });
  }

  // Frozen title rows stay put only where no table header needs the top of the window.
  const frozen = sheet.headerRow == null ? sheet.frozenRows ?? 0 : 0;
  const blocks = [];
  let run = null;
  sheet.rows.forEach((row, index) => {
    const band = bands.find((b) => index >= b.from && index <= b.to);
    if (band?.from === index) { blocks.push({ kind: 'pictures', key: `p${index}`, images: band.images, small: Math.max(...band.images.map((m) => m.height)) < 170 }); run = null; }
    if (band && !(row ?? []).some(filled)) return;
    const kind = hidden.has(index) ? 'folded' : 'rows';
    if (run?.kind !== kind) { run = { kind, key: `${kind}${index}`, rows: [] }; blocks.push(run); }
    const cells = [];
    for (let c = 0; c < count; c += 1) {
      if (covered.has(`${index}:${c}`)) continue;
      const cell = row?.[c];
      cells.push({ col: c, cell: cell ?? null, span: starts.get(`${index}:${c}`), spill: cell?.t !== 'n' && !filled(row?.[c + 1]) });
    }
    run.rows.push({ index, cells, height: heights[index], header: index === sheet.headerRow, stick: index < frozen ? tops[index] : undefined });
  });
  return { widths, blocks };
}
