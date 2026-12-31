// featureos:draggable-sidebar@1.1.1
// The order of the menu: how a saved one is read, and how a move changes it. Nothing here writes or knows the screen.
// catalogue: [{ id, label, items: [{ id, ... }] }], what the product ships. Order: { v: 2, groups: [{ g, items: [id] }] }, always the whole of it.

/** The top and the bottom of the menu. They are not items, so an order that names one is not an order. */
export const FIXED = ['brand', 'account'];
export const WIDTH = { usual: 292, min: 232, max: 360, step: 8 };

const texts = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
const free = (ids) => !ids.some((id) => FIXED.includes(id));

export const readWidth = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(WIDTH.max, Math.max(WIDTH.min, Math.round(v))) : WIDTH.usual);

/** A saved order as { flat } (the first version, a plain list) or { groups }; null when there is none or it is damaged. */
export function readOrder(saved) {
  if (texts(saved)) return saved.length && free(saved) ? { flat: saved } : null;
  const groups = saved?.v === 2 && Array.isArray(saved.groups) ? saved.groups : null;
  if (!groups?.length || !groups.every((s) => typeof s?.g === 'string' && texts(s.items))) return null;
  return free(groups.flatMap((s) => [s.g, ...s.items])) ? { groups } : null;
}

/**
 * The saved order against what the product ships now. Permissions play no part.
 * What was withdrawn keeps its place, so it returns there; a new item goes to the end of its section.
 * fresh: items that came after the person last arranged the menu.
 */
export function arrange(catalogue, saved) {
  const read = readOrder(saved);
  if (!read) return { groups: catalogue.map((s) => ({ g: s.id, items: s.items.map((n) => n.id) })), fresh: new Set() };
  const sections = new Map(catalogue.map((s) => [s.id, s]));
  const shipped = new Set(catalogue.flatMap((s) => s.items.map((n) => n.id)));
  const groups = []; const placed = new Set();
  const section = (g) => { let s = groups.find((x) => x.g === g); if (!s) { s = { g, items: [] }; groups.push(s); } return s; };
  const put = (g, id) => { if (!placed.has(id)) { placed.add(id); section(g).items.push(id); } };
  if (read.flat) {
    const at = new Map(read.flat.toReversed().map((id, i) => [id, read.flat.length - 1 - i]));
    for (const s of catalogue) { section(s.id); for (const n of s.items.filter((x) => at.has(x.id)).sort((a, b) => at.get(a.id) - at.get(b.id))) put(s.id, n.id); }
  } else {
    for (const { g, items } of read.groups) {
      section(g);
      for (const id of items) if (sections.has(g) || !shipped.has(id)) put(g, id); // the items of a withdrawn section go home below
    }
  }
  const known = new Set(read.flat ?? read.groups.flatMap((s) => s.items));
  const fresh = new Set();
  for (const s of catalogue) { section(s.id); for (const n of s.items) { if (!known.has(n.id)) fresh.add(n.id); put(s.id, n.id); } }
  return { groups, fresh };
}

/** What this person sees: only what they may open, and no section without anything in it. */
export function visible(catalogue, groups, allowed) {
  const items = new Map(catalogue.flatMap((s) => s.items.map((n) => [n.id, n])));
  const labels = new Map(catalogue.map((s) => [s.id, s.label]));
  return groups.filter((s) => labels.has(s.g))
    .map((s) => ({ id: s.g, label: labels.get(s.g), items: s.items.filter((id) => items.has(id) && allowed.has(id)).map((id) => items.get(id)) }))
    .filter((s) => s.items.length);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const insert = (list, value, before, is) => { const at = before === null ? -1 : list.findIndex((x) => is(x) === before); return at < 0 ? [...list, value] : list.toSpliced(at, 0, value); };

/** Puts an item before another one of section g, or at its end (before: null). The same groups come back when nothing changed. */
export function moveItem(groups, id, g, before = null) {
  if (id === before || !groups.some((s) => s.g === g)) return groups;
  const next = groups.map((s) => ({ g: s.g, items: s.items.filter((x) => x !== id) })).map((s) => (s.g === g ? { g, items: insert(s.items, id, before, (x) => x) } : s));
  return same(next, groups) ? groups : next;
}
/** Puts a section, with everything in it, before another one or at the end. */
export function moveSection(groups, g, before = null) {
  const moved = groups.find((s) => s.g === g);
  if (!moved || g === before) return groups;
  const next = insert(groups.filter((s) => s !== moved), moved, before, (s) => s.g);
  return same(next, groups) ? groups : next;
}

/** Where the arrow of an item leads: { g, before }, or null at the very top. view is what visible() gave. */
export function above(catalogue, groups, view, id) {
  const s = view.find((x) => x.items.some((n) => n.id === id));
  if (!s) return null;
  const at = s.items.findIndex((n) => n.id === id);
  if (at) return { g: s.id, before: s.items[at - 1].id };
  // The end of the section above. One that was emptied is not on the screen, but this brings it back.
  const shown = new Set(view.map((x) => x.id)); const shipped = new Set(catalogue.map((x) => x.id));
  const target = groups.slice(0, groups.findIndex((x) => x.g === s.id)).findLast((x) => shown.has(x.g) || (shipped.has(x.g) && !x.items.length));
  return target ? { g: target.g, before: null } : null;
}
export const sectionAbove = (view, g) => view[view.findIndex((s) => s.id === g) - 1]?.id ?? null;
