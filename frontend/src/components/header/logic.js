// featureos:global-header@1.0.0
// The rules of the header that can be wrong without looking wrong. No imports, so tests run them directly.

export const normalise = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** The same fixed order the server uses, for pages and actions. 0 = no match. */
export function score(query, { id, title, sub }) {
  const q = normalise(query);
  if (!q) return 0;
  const [i, t, s] = [normalise(id), normalise(title), normalise(sub)];
  if (i === q || t === q) return 1000;
  if (i.startsWith(q) || t.startsWith(q)) return 500;
  if (t.includes(q)) return 200;
  if (s.includes(q)) return 100;
  const words = q.split(/\s+/);
  return words.length > 1 && words.every((w) => t.includes(w) || s.includes(w)) ? 80 : 0;
}

/** Splits text around the first match: [before, match, after], or null. Accents are ignored but shown. */
export function splitMatch(text, query) {
  const q = normalise(query);
  if (!q) return null;
  let plain = '';
  const from = []; // from[i] = where character i of the plain text starts in the original
  for (const part of String(text ?? '').matchAll(/\P{M}\p{M}*/gu)) {
    const p = part[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (let k = 0; k < p.length; k += 1) from.push(part.index);
    plain += p;
  }
  const at = plain.indexOf(q);
  if (at < 0) return null;
  const [a, b] = [from[at], from[at + q.length] ?? text.length];
  return b > a ? [text.slice(0, a), text.slice(a, b), text.slice(b)] : null;
}

/** Server groups and local groups together: best row first, at most `perGroup` rows each. */
export function mergeGroups(query, groups, perGroup = 3) {
  return groups.filter((g) => g.items.length).map((g) => {
    const rows = g.items.map((item) => ({ item, score: item.score ?? score(query, item) })).sort((a, b) => b.score - a.score);
    return { ...g, total: Math.max(g.total ?? 0, rows.length), best: rows[0].score, items: rows.slice(0, perGroup).map((r) => r.item) };
  }).sort((a, b) => b.best - a.best);
}

export const badgeText = (n) => (n > 99 ? '99+' : String(n));

/** "Alex Dev (User)" -> "AD" */
export const initials = (name) => (String(name ?? '').replace(/\(.*?\)|\[.*?\]/g, ' ').match(/[\p{L}\p{N}][^\s]*/gu) ?? []).slice(0, 2).map((w) => [...w][0].toUpperCase()).join('');

export function addRecent(list, value, max) {
  const v = value.trim();
  return v ? [v, ...list.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, max) : list;
}

export function timeAgo(when, now = new Date()) {
  const then = new Date(when);
  const min = Math.floor((now - then) / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (then >= midnight) { const h = Math.floor(min / 60); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  const days = Math.ceil((midnight - then) / 864e5);
  if (days <= 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(then);
}

export function hexToHsv(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? (d / max) * 100 : 0, v: max * 100 };
}
export function hsvToHex({ h, s, v }) {
  const f = (n) => { const k = (n + h / 60) % 6; return (v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))); };
  return `#${[5, 3, 1].map((n) => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

const DATES = ['7', '30', '90', 'custom'];
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) ? v : '');
/** Reads the results page address. Bad values become "not set", so an old shared link still opens. */
export function readSearch(params, today) {
  const date = DATES.includes(params.get('date')) ? params.get('date') : '';
  const from = date === 'custom' ? day(params.get('from')) : '';
  const to = date === 'custom' ? day(params.get('to')) : '';
  const usable = date !== 'custom' || Boolean(from && to && from <= to && to <= today);
  return {
    q: (params.get('q') ?? '').trim().slice(0, 200), module: params.getAll('module'), type: params.getAll('type'), status: params.getAll('status'),
    date, from, to, datesReady: usable, sort: ['newest', 'oldest'].includes(params.get('sort')) ? params.get('sort') : 'relevance',
    page: Math.min(25, Math.max(1, Math.floor(Number(params.get('page'))) || 1)),
  };
}
