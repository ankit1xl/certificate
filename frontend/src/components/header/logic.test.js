// featureos:global-header@1.0.0
// Run with: node --test src/components/header/logic.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { addRecent, badgeText, hexToHsv, hsvToHex, initials, mergeGroups, readSearch, score, splitMatch, timeAgo } from './logic.js';

function display(stored = {}, path) {
  const root = { dataset: {}, vars: {}, style: { setProperty: (k, v) => { root.vars[k] = v; } } };
  const localStorage = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: (k) => { delete stored[k]; } };
  const window = path ? { location: { pathname: path } } : {};
  vm.runInNewContext(fs.readFileSync(new URL('../../../public/display.js', import.meta.url), 'utf8'), { window, localStorage, document: { documentElement: root } });
  return { ...window.certDisplay, root, stored };
}

test('ranking order is fixed', () => {
  const item = { id: 'ORD-1042', title: 'José Fernández', sub: 'Northside College · Pune' };
  assert.deepEqual(['ord-1042', 'jose fernandez', 'jose', 'fernan', 'north', 'pune jose', 'zzz', ' '].map((q) => score(q, item)), [1000, 1000, 500, 200, 100, 80, 0, 0]);
  const groups = mergeGroups('pay', [{ module: 'a', items: [{ title: 'Repay' }] }, { module: 'b', total: 9, items: [1, 2, 3, 4].map((n) => ({ title: `Pay ${n}` })) }, { module: 'c', items: [] }]);
  assert.deepEqual(groups.map((g) => [g.module, g.items.length, g.total]), [['b', 3, 9], ['a', 1, 1]]);
});
test('only the first match is marked, accents kept', () => {
  assert.deepEqual(splitMatch('José José', 'jose'), ['', 'José', ' José']);
  assert.deepEqual(splitMatch('Jose\u0301 Rao', 'jose r'), ['', 'Jose\u0301 R', 'ao']);
  assert.equal(splitMatch('Rao', 'x'), null);
});
test('badge stops at 99+', () => assert.deepEqual([1, 99, 100, 4000].map(badgeText), ['1', '99', '99+', '99+']));
test('initials', () => assert.deepEqual(['Alex Dev (User)', 'priya', '', undefined, 'Élan de Vries'].map(initials), ['AD', 'P', '', '', 'ÉD']));
test('recent lists are short and have no duplicates', () => assert.deepEqual(addRecent(['a', 'B', 'c', 'd', 'e'], 'b', 5), ['b', 'a', 'c', 'd', 'e']));
test('times', () => {
  const now = new Date(2026, 5, 10, 12, 0);
  assert.deepEqual([[2026, 5, 10, 11, 55], [2026, 5, 10, 10, 30], [2026, 5, 9, 23, 0], [2026, 5, 7, 9, 0]].map((a) => timeAgo(new Date(...a), now)), ['5 min ago', '1 hour ago', 'Yesterday', '3 days ago']);
});
test('colour conversion survives a round trip', () => { for (const h of ['#1B57B3', '#FFFFFF', '#000000', '#FDD835', '#D81B60', '#00897B']) assert.equal(hsvToHex(hexToHsv(h)), h); });
test('search address drops bad values', () => {
  const s = readSearch(new URLSearchParams('q= x &date=12&from=2026-01-01&sort=odd&page=-3&module=a&module=b'), '2026-06-01');
  assert.deepEqual([s.q, s.date, s.from, s.sort, s.page, s.module], ['x', '', '', 'relevance', 1, ['a', 'b']]);
  assert.equal(readSearch(new URLSearchParams('date=custom&from=2026-05-02&to=2026-05-01'), '2026-06-01').datesReady, false);
  assert.equal(readSearch(new URLSearchParams('date=custom&from=2026-05-01&to=2026-07-01'), '2026-06-01').datesReady, false);
  assert.equal(readSearch(new URLSearchParams('date=custom&from=2026-05-01&to=2026-05-02'), '2026-06-01').datesReady, true);
});
test('colour codes', () => {
  const d = display();
  assert.deepEqual(['1b57b3', '#1b57b3', '#1b57b', 'red', '#1b57bz', null].map(d.cleanHex), ['#1B57B3', '#1B57B3', null, null, null, null]);
});
test('text on the accent is the more readable of white and near-black', () => {
  const d = display();
  assert.deepEqual(['#1d4e89', '#8db8ea', '#FDD835', '#000000'].map(d.textOn), ['#ffffff', '#0f1113', '#0f1113', '#ffffff']);
  for (const p of d.PRESETS) for (const t of ['light', 'dark']) assert.ok(d.contrast(p[t], d.textOn(p[t])) >= 4.5, `${p.name} ${t}`);
});
test('accent text reads at 4.5:1 on tints for every preset and for awkward custom colours', () => {
  const d = display();
  for (const h of [...d.PRESETS.flatMap((p) => [p.light, p.dark]), '#FDD835', '#FFFFFF', '#000000', '#111111', '#00FF00']) {
    assert.ok(d.contrast(d.inkFor(h, 'light'), '#eaeef2') >= 4.5, `${h} light`);
    assert.ok(d.contrast(d.inkFor(h, 'dark'), '#232e39') >= 4.5, `${h} dark`);
  }
});
test('saved settings: damaged values fall back, the old theme key is carried over', () => {
  assert.equal(display({ 'cert.display': '{bad' }).root.dataset.theme, 'light');
  const odd = display({ 'cert.display': JSON.stringify({ theme: 'x', accent: 'custom', custom: 'nope', size: 'xl', density: 4 }) });
  assert.deepEqual({ ...odd.root.dataset, acc: odd.root.vars['--acc'] }, { theme: 'light', size: 'm', density: 'default', acc: '#1d4e89' });
  const old = display({ theme: 'dark' });
  assert.equal(old.root.dataset.theme, 'dark');
  assert.equal(old.stored.theme, undefined);
  assert.equal(JSON.parse(old.stored['cert.display']).theme, 'dark');
});
test('looks: from the address, and the accent nobody chose follows them', () => {
  const look = (path) => display({}, path).root.dataset.look ?? null;
  assert.deepEqual(['/admin', '/admin/students', '/', '/login', '/partners/register', '/administer', '/partner/upload', '/student', '/search', '/exports/1', '/r/abc'].map(look), ['ocean', 'ocean', 'paper', 'paper', 'paper', 'paper', null, null, null, null, null]);
  const saved = (accent) => ({ 'cert.display': JSON.stringify({ theme: 'light', accent }) });
  const acc = (accent, path) => display(saved(accent), path).root.vars['--acc'];
  assert.deepEqual(['ink', 'auto', undefined, 'navy', 'rose'].map((a) => acc(a, '/admin')), ['#0b6b7a', '#0b6b7a', '#0b6b7a', '#1d4e89', '#c84769']); // 'ink' was saved without a choice
  assert.deepEqual(['ink', 'auto', 'ocean'].map((a) => acc(a, '/partner')), ['#1d4e89', '#1d4e89', '#0b6b7a']);
  assert.deepEqual(['auto', 'navy', 'rose'].map((a) => acc(a, '/')), ['#0b6b7a', '#0b6b7a', '#0b6b7a']); // the public site keeps its own colour
  const d = display({}, '/partner');
  d.setLook('ocean'); assert.equal(d.root.vars['--acc'], '#0b6b7a');
  d.setLook(null); assert.equal(d.root.vars['--acc'], '#1d4e89'); assert.equal('look' in d.root.dataset, false);
});
test('accent text reads at 4.5:1 on the tints of the looks', () => {
  const d = display({}, '/admin');
  for (const h of [...d.PRESETS.flatMap((p) => [p.light, p.dark]), '#FDD835', '#FFFFFF', '#000000', '#00FF00']) {
    assert.ok(d.contrast(d.inkFor(h, 'light'), '#e3eff1') >= 4.5, `${h} light`);
    assert.ok(d.contrast(d.inkFor(h, 'dark'), '#1c3037') >= 4.5, `${h} dark`);
  }
});
