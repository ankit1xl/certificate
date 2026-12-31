// node --test src/lib/lessons.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { parseVideoLink } from './videoLink.js';
import { covered, createWatch, merge, percentOf, resumeAt, subtract } from './watched.js';

test('recognises YouTube and Vimeo links', () => {
  const id = 'dQw4w9WgXcQ';
  for (const link of [`https://www.youtube.com/watch?v=${id}`, `https://m.youtube.com/watch?app=desktop&v=${id}&t=30s`, `https://youtu.be/${id}?si=abc`, `https://youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}?feature=share`, `https://www.youtube-nocookie.com/embed/${id}`]) assert.deepEqual(parseVideoLink(link), { provider: 'youtube', id, hash: null }, link);
  assert.deepEqual(parseVideoLink('https://vimeo.com/76979871'), { provider: 'vimeo', id: '76979871', hash: null });
  for (const link of ['https://vimeo.com/76979871/8272103f6e', 'https://player.vimeo.com/video/76979871?h=8272103f6e']) assert.deepEqual(parseVideoLink(link), { provider: 'vimeo', id: '76979871', hash: '8272103f6e' });
  for (const link of ['', 'nonsense', 'https://example.com/video.mp4', 'https://youtube.com/@channel', 'https://www.youtube.com/playlist?list=PL1', 'https://evil.test/youtube.com/watch?v=dQw4w9WgXcQ', 'https://vimeo.com/about', 'javascript:alert(1)']) assert.equal(parseVideoLink(link), null, link);
});
test('uses the same link rules as the server', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replaceAll('\r', '');
  assert.equal(read('./videoLink.js'), read('../../../backend/services/videoLink.js'));
});
test('joins and subtracts ranges', () => {
  assert.deepEqual(merge([[5, 9], [0, 3], [3, 6], [20, 20]]), [[0, 9]]);
  assert.deepEqual(subtract([[0, 10], [20, 30]], [[3, 5], [25, 40]]), [[0, 3], [5, 10], [20, 25]]);
  assert.equal(covered([[0, 5], [4, 10]]), 10);
  assert.equal(percentOf([[0, 90]], 100), 90);
});
test('continues at the first part not watched', () => {
  assert.equal(resumeAt([], 100), 0);
  assert.equal(resumeAt([[0, 40]], 100), 40);
  assert.equal(resumeAt([[0, 10], [11, 40]], 100), 40);
  assert.equal(resumeAt([[0, 98]], 100), 0);
});
test('counts played parts only', () => {
  const w = createWatch();
  w.playing(true);
  for (let s = 0; s <= 10; s += 1) w.time(s, s * 1000);
  w.time(80, 11_000); // jumped ahead
  w.time(81, 12_000);
  assert.deepEqual(w.ranges, [[0, 10], [80, 81]]);
  w.playing(false); // paused, then moved while paused
  w.time(20, 13_000);
  w.time(30, 50_000);
  w.playing(true);
  w.time(95, 60_000);
  w.time(96, 61_000);
  assert.deepEqual(w.unsent([[0, 8]]), [[8, 10], [80, 81], [95, 96]]);
});
