// Run with: node --test src/components/certificate/design.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { heightOf, isCentred, merge, moved, PAGE, resized, toMm, toPoints } from './design.js';

const text = { kind: 'text', x: 110, y: 100, w: 200, size: 10, lines: 2 };
const qr = { kind: 'qr', ratio: 1, x: 300, y: 402, w: 88 };
test('an element never leaves the page', () => {
  assert.deepEqual(moved(text, -50, 9999), { x: 0, y: 569.2 });
  assert.equal(moved(text, 9999, 0).x, 641.8);
  assert.equal(resized(qr, 9999, 64).w, 193.2);
  assert.equal(resized(qr, 5, 64).w, 64);
});
test('near the middle it snaps, with the keys it does not', () => {
  assert.ok(isCentred({ ...text, ...moved(text, 318, 5) }));
  assert.equal(moved(text, 318, 5, false).x, 318);
});
test('changes win over the standard, colours follow the template until changed', () => {
  const standard = { title: { color: '#000000', size: 38 }, nameLine: { color: '#111111' }, body: { color: '#222222' } };
  assert.deepEqual(merge(standard, { title: { size: 20 }, nameLine: { color: '#abcdef' } }, { primaryColor: '#aa0000', accentColor: '#00aa00' }), { title: { color: '#aa0000', size: 20 }, nameLine: { color: '#abcdef' }, body: { color: '#222222' } });
});
test('measures', () => { assert.equal(heightOf(text), 26); assert.equal(heightOf(qr), 88); assert.equal(toMm(PAGE.W), 297); assert.equal(Math.round(toPoints(210) * 100) / 100, 595.28); });
