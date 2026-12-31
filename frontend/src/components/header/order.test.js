// featureos:draggable-sidebar@1.1.1
// Run with: node --test src/components/header/order.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { above, arrange, moveItem, moveSection, readOrder, readWidth, sectionAbove, visible } from './order.js';

const shop = (spec) => Object.entries(spec).map(([id, ids]) => ({ id, label: id.toUpperCase(), items: ids.split(' ').map((n) => ({ id: n, label: n })) }));
const SHOP = shop({ manage: 'home people courses', business: 'fees leads', setup: 'reports settings' });
const all = new Set(SHOP.flatMap((s) => s.items.map((n) => n.id)));
const flat = (groups) => groups.map((s) => `${s.g}: ${s.items.join(' ')}`).join(' | ');
const seen = (catalogue, groups, allowed = all) => visible(catalogue, groups, allowed).map((s) => `${s.id}: ${s.items.map((n) => n.id).join(' ')}`).join(' | ');
const order = (groups) => ({ v: 2, groups });
const start = () => arrange(SHOP, undefined).groups;
const without = (...ids) => new Set([...all].filter((id) => !ids.includes(id)));

test('nothing saved: the usual order, nothing marked new', () => {
  const { groups, fresh } = arrange(SHOP, undefined);
  assert.equal(flat(groups), 'manage: home people courses | business: fees leads | setup: reports settings');
  assert.equal(fresh.size, 0);
});
test('reading is stable: any number of starts gives the same order and leaves the saved value alone', () => {
  const saved = order(moveItem(start(), 'courses', 'manage', 'home')); const text = JSON.stringify(saved);
  let groups = saved.groups;
  for (let i = 0; i < 5; i += 1) groups = arrange(SHOP, JSON.parse(text)).groups;
  assert.equal(flat(groups), 'manage: courses home people | business: fees leads | setup: reports settings');
  arrange(SHOP, saved);
  assert.equal(JSON.stringify(saved), text);
});
test('moves: inside a section, into another one, and to the end', () => {
  assert.equal(flat(moveItem(start(), 'home', 'manage')), 'manage: people courses home | business: fees leads | setup: reports settings');
  const crossed = moveItem(start(), 'people', 'setup', 'settings');
  assert.equal(flat(crossed), 'manage: home courses | business: fees leads | setup: reports people settings');
  assert.equal(flat(arrange(SHOP, order(crossed)).groups), flat(crossed)); // the saved section wins over the shipped one
});
test('a move to the same place changes nothing', () => {
  const groups = start();
  for (const same of [moveItem(groups, 'home', 'manage', 'home'), moveItem(groups, 'home', 'manage', 'people'), moveItem(groups, 'leads', 'business'), moveItem(groups, 'home', 'nowhere'), moveSection(groups, 'setup'), moveSection(groups, 'manage', 'business')]) assert.equal(same, groups);
});
test('a section takes its items along', () => {
  const groups = moveSection(moveItem(start(), 'home', 'setup', 'reports'), 'setup', 'manage');
  assert.equal(flat(groups), 'setup: home reports settings | manage: people courses | business: fees leads');
  assert.equal(flat(arrange(SHOP, order(groups)).groups), flat(groups));
});
test('the arrow goes up one place, and from the top of a section to the end of the one above', () => {
  const groups = start(); const view = visible(SHOP, groups, all);
  assert.deepEqual(above(SHOP, groups, view, 'courses'), { g: 'manage', before: 'people' });
  assert.deepEqual(above(SHOP, groups, view, 'fees'), { g: 'manage', before: null });
  assert.equal(above(SHOP, groups, view, 'home'), null);
  assert.deepEqual([sectionAbove(view, 'setup'), sectionAbove(view, 'manage')], ['business', null]);
});
test('a section that was emptied is hidden, stays saved and can be filled again by the arrow', () => {
  let groups = moveItem(moveItem(start(), 'fees', 'setup'), 'leads', 'setup');
  assert.equal(seen(SHOP, groups), 'manage: home people courses | setup: reports settings fees leads');
  groups = arrange(SHOP, order(groups)).groups;
  assert.deepEqual(above(SHOP, groups, visible(SHOP, groups, all), 'reports'), { g: 'business', before: null });
});
test('access taken away and given back: the place is kept, also through a move in between', () => {
  const mine = moveItem(start(), 'leads', 'manage', 'people'); const fewer = without('leads', 'reports', 'settings');
  assert.equal(seen(SHOP, mine, fewer), 'manage: home people courses | business: fees');
  const view = visible(SHOP, mine, fewer); const to = above(SHOP, mine, view, 'courses');
  const moved = moveItem(mine, 'courses', to.g, to.before);
  assert.equal(seen(SHOP, arrange(SHOP, order(moved)).groups), 'manage: home leads courses people | business: fees | setup: reports settings');
});
test('a new item goes to the end of its section and is marked; the rest stays', () => {
  const mine = moveSection(moveItem(start(), 'home', 'business', 'fees'), 'business', 'manage');
  const more = shop({ manage: 'fresh home people courses', business: 'fees leads', setup: 'reports settings', extra: 'later' });
  const { groups, fresh } = arrange(more, order(mine));
  assert.equal(flat(groups), 'business: home fees leads | manage: people courses fresh | setup: reports settings | extra: later');
  assert.deepEqual([...fresh], ['fresh', 'later']);
});
test('a withdrawn item disappears and returns to its place, also through a move in between', () => {
  const mine = moveItem(start(), 'courses', 'manage', 'people');
  const less = shop({ manage: 'home people', business: 'fees leads', setup: 'reports settings' });
  let { groups } = arrange(less, order(mine));
  assert.equal(seen(less, groups), 'manage: home people | business: fees leads | setup: reports settings');
  groups = moveItem(groups, 'leads', 'business', 'fees');
  assert.equal(flat(arrange(SHOP, order(groups)).groups), 'manage: home courses people | business: leads fees | setup: reports settings');
});
test('a withdrawn section: its items go to the section they ship in', () => {
  const { groups, fresh } = arrange(SHOP, order([{ g: 'gone', items: ['leads', 'home'] }, { g: 'manage', items: ['people', 'courses'] }]));
  assert.equal(seen(SHOP, groups), 'manage: people courses home | business: fees leads | setup: reports settings');
  assert.deepEqual([...fresh], ['fees', 'reports', 'settings']);
});
test('the first saved form, a plain list, orders the items and is never taken for damage', () => {
  const { groups } = arrange(SHOP, ['settings', 'leads', 'gone', 'people', 'home', 'leads']);
  assert.equal(flat(groups), 'manage: people home courses | business: leads fees | setup: settings reports');
});
test('damaged values give the usual order', () => {
  const usual = flat(start());
  for (const bad of [null, 7, '', 'x', {}, [], ['home', 3], { v: 1, groups: [] }, { v: 2 }, { v: 2, groups: [] }, { v: 2, groups: [null] }, { v: 2, groups: [{ g: 'manage' }] }, { v: 2, groups: [{ g: 'manage', items: [null] }] }, ['brand', 'home'], order([{ g: 'manage', items: ['account', 'home'] }])]) {
    assert.equal(readOrder(bad), null, JSON.stringify(bad)); assert.equal(flat(arrange(SHOP, bad).groups), usual);
  }
});
test('an item or section saved twice is kept once', () => {
  const { groups } = arrange(SHOP, order([{ g: 'manage', items: ['people', 'people', 'home'] }, { g: 'business', items: ['home', 'fees', 'leads'] }, { g: 'manage', items: ['courses'] }]));
  assert.equal(flat(groups), 'manage: people home courses | business: fees leads | setup: reports settings');
});
test('the width is read safely', () => assert.deepEqual([undefined, null, '300', NaN, Infinity, 10, 9999, 300.4].map(readWidth), [292, 292, 292, 292, 292, 232, 360, 300]));
