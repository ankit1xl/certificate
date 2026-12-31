import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creditWatch, finishable, gradeQuiz, lessonState, lessonStates, mergeRanges, requirements } from '../services/lessonRules.js';
import { parseVideoLink } from '../services/videoLink.js';

const YT = 'dQw4w9WgXcQ';
const T0 = new Date('2026-01-01T10:00:00Z');
const at = (seconds) => new Date(T0.getTime() + seconds * 1000);
const video = { _id: 'v', type: 'video', url: `https://youtu.be/${YT}`, durationSeconds: 100 };
const sum = (ranges) => ranges.reduce((n, [a, b]) => n + b - a, 0);
const all = { trackVideos: true, inOrder: true, readingTime: true };

test('YouTube links in every usual form are recognised', () => {
  for (const url of [`https://www.youtube.com/watch?v=${YT}`, `https://youtube.com/watch?list=PL1&v=${YT}&t=42s`, `http://m.youtube.com/watch?v=${YT}`, `https://music.youtube.com/watch?v=${YT}`,
    `https://youtu.be/${YT}`, `https://youtu.be/${YT}?si=abc&t=3`, `https://www.youtube.com/shorts/${YT}?feature=share`, `https://www.youtube.com/live/${YT}`, `https://www.youtube.com/embed/${YT}?start=4`, `https://www.youtube-nocookie.com/embed/${YT}`]) {
    assert.deepEqual(parseVideoLink(url), { provider: 'youtube', id: YT, hash: null }, url);
  }
});
test('Vimeo links are recognised, with the hash of an unlisted video', () => {
  const plain = { provider: 'vimeo', id: '76979871', hash: null };
  for (const url of ['https://vimeo.com/76979871', 'https://www.vimeo.com/76979871?share=copy', 'https://player.vimeo.com/video/76979871', 'https://vimeo.com/channels/staffpicks/76979871', 'https://vimeo.com/showcase/123/video/76979871']) assert.deepEqual(parseVideoLink(url), plain, url);
  for (const url of ['https://vimeo.com/76979871/abcdef1234', 'https://player.vimeo.com/video/76979871?h=abcdef1234&badge=0', 'https://vimeo.com/76979871/abcdef1234?share=copy']) assert.deepEqual(parseVideoLink(url), { ...plain, hash: 'abcdef1234' }, url);
});
test('other links are not taken for a video', () => {
  for (const url of [undefined, '', 'nonsense', `javascript:alert("${YT}")`, `https://evil.test/watch?v=${YT}`, `https://youtube.com.evil.test/watch?v=${YT}`, `https://notyoutube.com/watch?v=${YT}`, 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/@channel',
    'https://www.youtube.com/playlist?list=PL1', 'https://www.youtube.com/embed/videoseries?list=PL1', 'https://www.youtube.com/embed/live_stream?channel=x', 'https://vimeo.com/', 'https://vimeo.com/event/123', 'https://vimeo.com/showcase/123', 'https://example.test/a.mp4']) assert.equal(parseVideoLink(url), null, String(url));
});

test('what a lesson asks for follows its type and the course settings', () => {
  assert.equal(requirements(video, {}).auto, false);
  assert.equal(requirements(video, undefined).auto, false);
  assert.equal(requirements(video, all).auto, true);
  assert.equal(requirements({ type: 'video', url: 'https://example.test/a.mp4' }, all).auto, false);
  assert.equal(requirements({ type: 'link', url: video.url }, all).auto, false);
  const text = (n) => ({ type: 'text', body: Array(n).fill('word').join(' ') });
  assert.deepEqual([1, 200, 201, 5000].map((n) => requirements(text(n), all).reading), [15, 60, 61, 600]);
  assert.equal(requirements(text(200), {}).reading, null);
  const quiz = [{ _id: 'q', text: 'x', options: ['a', 'b'], correctIndex: 0 }];
  assert.deepEqual(requirements({ ...text(200), quiz }, all), { video: null, quiz: true, reading: null, auto: true });
  assert.equal(requirements({ type: 'link', url: 'https://a.test', quiz }, {}).auto, true);
});

test('ranges are rounded, clipped, sorted and joined', () => {
  assert.deepEqual(mergeRanges([[20.4, 30.1], [10.3, 20.4], [90, 500], [-5, 2], [7, 7], [9, 8], [200, 300]], 100), [[0, 2], [10, 30], [90, 100]]);
});
test('honest watching is credited in full at normal and double speed', () => {
  for (const speed of [1, 2]) {
    let p = { openedAt: T0 };
    for (let t = 10; t * speed <= 100; t += 10) p = { ...p, ...creditWatch(video, p, { ranges: [[(t - 10) * speed, t * speed]] }, at(t)) };
    assert.deepEqual(p.ranges, [[0, 100]], `speed ${speed}`);
  }
});
test('skipping, replaying and a faked speed earn nothing extra', () => {
  let p = { openedAt: T0 };
  p = { ...p, ...creditWatch(video, p, { ranges: [[90, 100]] }, at(10)) };
  assert.equal(lessonState(video, { learning: all, done: false, progress: p, now: at(10) }).video.watchedPercent, 10);
  assert.equal(creditWatch(video, p, { ranges: [[90, 100]] }, at(60)), null);
  const fast = creditWatch(video, p, { ranges: [[0, 90]] }, at(20));
  assert.ok(sum(fast.ranges) - 10 <= 25, `credited ${sum(fast.ranges) - 10}`);
});
test('a burst of small reports shares one allowance', () => {
  let p = { openedAt: T0 };
  for (let i = 0; i < 50; i += 1) p = { ...p, ...creditWatch(video, p, { ranges: [[i * 2, i * 2 + 2]] }, at(1)) };
  assert.ok(sum(p.ranges) <= 7, `credited ${sum(p.ranges)}`);
});
test('the reported duration can grow but not shrink, and the lesson\'s own value wins', () => {
  const open = { ...video, durationSeconds: undefined };
  assert.equal(creditWatch(open, { openedAt: T0 }, { ranges: [[0, 4]], durationSeconds: 4 }, at(10)), null);
  assert.equal(creditWatch(open, { openedAt: T0 }, { ranges: [[0, 4]], durationSeconds: 1e9 }, at(10)), null);
  let p = { openedAt: T0, ...creditWatch(open, { openedAt: T0 }, { ranges: [[0, 10]], durationSeconds: 100.7 }, at(10)) };
  assert.equal(p.durationSeconds, 100);
  p = { ...p, ...creditWatch(open, p, { ranges: [[10, 20]], durationSeconds: 20 }, at(20)) };
  assert.equal(p.durationSeconds, 100);
  p = { ...p, ...creditWatch(open, p, { ranges: [], durationSeconds: 200 }, at(30)) };
  assert.equal(p.durationSeconds, 200);
  const own = { openedAt: T0, ...creditWatch(video, { openedAt: T0 }, { ranges: [[0, 10]], durationSeconds: 10 }, at(10)) };
  assert.equal(lessonState(video, { learning: all, done: false, progress: own, now: at(10) }).video.watchedPercent, 10);
});
test('another video in the same lesson starts from zero', () => {
  const p = { openedAt: T0, ...creditWatch({ ...video, durationSeconds: undefined }, { openedAt: T0 }, { ranges: [[0, 20]], durationSeconds: 500 }, at(10)) };
  const other = { ...video, url: 'https://vimeo.com/76979871', durationSeconds: undefined };
  assert.deepEqual(lessonState(other, { learning: all, done: false, progress: p, now: at(10) }).video, { watchedPercent: 0, neededPercent: 90, ranges: [], durationSeconds: null });
  assert.equal(creditWatch(other, p, { ranges: [], durationSeconds: 50 }, at(20)).durationSeconds, 50);
});
test('the stored list of ranges stays small', () => {
  const long = { ...video, durationSeconds: 80_000 };
  const p = creditWatch(long, { openedAt: T0 }, { ranges: Array.from({ length: 2000 }, (_, i) => [i * 3, i * 3 + 1]) }, at(20_000));
  assert.equal(p.ranges.length, 500);
});

test('a quiz answer sheet must be complete and possible', () => {
  const quiz = [{ _id: 'a', options: ['1', '2'], correctIndex: 1 }, { _id: 'b', options: ['1', '2'], correctIndex: 0 }];
  const sheet = (...o) => o.map(([question, option]) => ({ question, option }));
  assert.equal(gradeQuiz(quiz, sheet(['a', 1], ['b', 0])), 2);
  assert.equal(gradeQuiz(quiz, sheet(['a', 1], ['b', 1])), 1);
  for (const bad of [sheet(['a', 1]), sheet(['a', 1], ['a', 1]), sheet(['a', 1], ['c', 0]), sheet(['a', 1], ['b', 2]), sheet(['a', 1], ['b', 0], ['a', 0])]) assert.equal(gradeQuiz(quiz, bad), null);
});

test('order: later lessons wait, finished ones are never locked again', () => {
  const course = { learning: { inOrder: true }, materials: ['1', '2', '3', '4'].map((_id) => ({ _id, type: 'link', url: 'https://a.test' })) };
  const locks = (done) => lessonStates(course, new Set(done), new Map(), T0).map((s) => s.locked);
  assert.deepEqual(locks([]), [false, true, true, true]);
  assert.deepEqual(locks(['1']), [false, false, true, true]);
  assert.deepEqual(locks(['3']), [false, true, false, true]);
  assert.deepEqual(lessonStates(course, new Set(['3']), new Map(), T0)[3].open, ['Finish lesson 1 first']);
});
test('proven lessons finish in turn, but a hand-ticked one in between stops the chain', () => {
  const quiz = [{ _id: 'q', text: 'x', options: ['a', 'b'], correctIndex: 0 }];
  const l = (_id, extra) => ({ _id, type: 'link', url: 'https://a.test', ...extra });
  const progress = new Map(['1', '2', '4'].map((id) => [id, { quizPassedAt: T0, quizKey: 'q' }]));
  const course = { learning: { inOrder: true }, materials: [l('1', { quiz }), l('2', { quiz }), l('3'), l('4', { quiz })] };
  assert.deepEqual(finishable(course, new Set(), progress, T0), ['1', '2']);
  // New questions have to be answered again.
  const changed = { ...course, materials: [l('1', { quiz: [...quiz, { ...quiz[0], _id: 'r' }] }), ...course.materials.slice(1)] };
  assert.deepEqual(finishable(changed, new Set(), progress, T0), []);
});
