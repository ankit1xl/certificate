import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, makeAdmin, makeCourse, makePartner, makeStudent, models } from './helpers.js';

const { Certificate, Course, Enrollment, LessonProgress, AuditLog } = models;
const { recheckCourse } = await import('../services/enrollmentService.js');
const { syncSearch } = await import('../services/search/index.js');
const { default: SearchDocument } = await import('../models/SearchDocument.js');
const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const ALL = { trackVideos: true, inOrder: true, readingTime: true };
const SECRET = 'zebra-answer';
const quiz = [
  { text: 'First question', options: ['wrong one', SECRET], correctIndex: 1 },
  { text: 'Second question', options: ['right', 'not right', 'neither'], correctIndex: 0 },
];
const video = (extra) => ({ title: 'Film', type: 'video', url: YT, durationSeconds: 100, ...extra });
const text = (extra) => ({ title: 'Read', type: 'text', body: 'Some words to read', ...extra });
let n = 0;
/** A student enrolled in a new course; `at(i)` is the address of lesson i. */
async function setUp(materials, learning = ALL, extra = {}) {
  n += 1;
  const course = await makeCourse({ materials, learning, ...extra });
  const { student, as } = await makeStudent(`lesson${n}@example.test`);
  const enrollment = await Enrollment.create({ student: student._id, course: course._id, source: 'admin', status: 'active', entitlements: [{ certificateType: 'completion', status: 'active' }] });
  const base = `/api/students/courses/${enrollment._id}`;
  const at = (i) => `${base}/materials/${course.materials[i]._id}`;
  const key = (i) => ({ enrollment: enrollment._id, material: course.materials[i]._id });
  return {
    course, student, as, enrollment, base, at, key,
    lessons: async () => (await as.get(base)).body.data.enrollment.course.materials,
    fresh: () => Enrollment.findById(enrollment._id).lean(),
    certificates: () => Certificate.countDocuments({ enrollment: enrollment._id }),
    /** Moves the stored times back, as if that many seconds had passed. */
    wait: async (i, seconds) => {
      const p = await LessonProgress.findOne(key(i)).lean(); const back = {};
      for (const f of ['openedAt', 'creditedAt', 'quizFailedAt']) if (p[f]) back[f] = new Date(p[f] - seconds * 1000);
      await LessonProgress.updateOne(key(i), back);
    },
    answers: (i, right = true) => ({ answers: course.materials[i].quiz.map((q) => ({ question: String(q._id), option: right ? q.correctIndex : (q.correctIndex + 1) % q.options.length })) }),
  };
}
const seconds = (body) => body.data.state.video.ranges.reduce((sum, [a, b]) => sum + b - a, 0);

test('an untouched lesson cannot be ticked', async () => {
  const s = await setUp([video(), text(), text({ quiz })], { ...ALL, inOrder: false });
  for (const i of [0, 1, 2]) {
    const res = await s.as.put(s.at(i)).send({ done: true });
    assert.equal(res.status, 409); assert.equal(res.body.code, 'LESSON_NOT_READY');
    assert.equal(res.body.details.length, 1);
  }
  assert.deepEqual((await s.fresh()).completedMaterials, []);
  assert.equal(await s.certificates(), 0);
});

test('video: only played parts count, then it finishes by itself with one certificate', async () => {
  const s = await setUp([video()]);
  assert.equal((await s.as.post(s.at(0) + '/open')).status, 200);
  await s.wait(0, 10);
  let res = await s.as.post(s.at(0) + '/watch').send({ ranges: [[90, 100]], durationSeconds: 100 });
  assert.equal(res.body.data.state.video.watchedPercent, 10); assert.equal(res.body.data.state.done, false);
  await s.wait(0, 300);
  res = await s.as.post(s.at(0) + '/watch').send({ ranges: [[90, 100], [90, 100], [95, 5000]], durationSeconds: 100 });
  assert.equal(res.body.data.state.video.watchedPercent, 10, 'a replay adds nothing');
  res = await s.as.post(s.at(0) + '/watch').send({ ranges: [[0, 79]] });
  assert.equal(res.body.data.state.video.watchedPercent, 89); assert.equal(res.body.data.status, 'active');
  assert.equal((await s.as.put(s.at(0)).send({ done: true })).status, 409);
  await s.wait(0, 10);
  res = await s.as.post(s.at(0) + '/watch').send({ ranges: [[79, 80]] });
  assert.equal(res.body.data.state.done, true);
  assert.deepEqual([res.body.data.progressPercent, res.body.data.status, res.body.data.nextUnlocked], [100, 'completed', null]);
  assert.equal(await s.certificates(), 1);
  assert.ok((await LessonProgress.findOne(s.key(0))).doneAt);
});

test('video: faked speed, faked duration and simultaneous reports stay inside real time', async () => {
  const s = await setUp([video(), video({ durationSeconds: undefined })], { ...ALL, inOrder: false });
  let res = await s.as.post(s.at(0) + '/watch').send({ ranges: [[0, 100]], durationSeconds: 5 });
  assert.equal(seconds(res.body), 5); assert.equal(res.body.data.state.video.durationSeconds, 100);
  await s.wait(0, 10);
  await Promise.all(Array.from({ length: 8 }, (_, i) => s.as.post(s.at(0) + '/watch').send({ ranges: [[10 + i * 10, 20 + i * 10]] })));
  const total = (await LessonProgress.findOne(s.key(0)).lean()).ranges.reduce((sum, [a, b]) => sum + b - a, 0);
  assert.ok(total > 5 && total <= 5 + 27, `credited ${total}`);

  await s.as.post(s.at(1) + '/open'); await s.wait(1, 10);
  await s.as.post(s.at(1) + '/watch').send({ ranges: [[0, 10]], durationSeconds: 200 });
  await s.wait(1, 10);
  res = await s.as.post(s.at(1) + '/watch').send({ ranges: [[10, 12]], durationSeconds: 12 });
  assert.equal(res.body.data.state.video.durationSeconds, 200); assert.equal(res.body.data.state.done, false);
});

test('two simultaneous honest reports are both kept', async () => {
  const s = await setUp([video()]);
  await s.as.post(s.at(0) + '/open'); await s.wait(0, 30);
  await Promise.all([[0, 10], [20, 30]].map((r) => s.as.post(s.at(0) + '/watch').send({ ranges: [r] })));
  await s.wait(0, 10);
  const { body } = await s.as.post(s.at(0) + '/watch').send({ ranges: [[0, 10], [20, 30]] });
  assert.deepEqual(body.data.state.video.ranges, [[0, 10], [20, 30]]);
});

test('watch reports are checked', async () => {
  const s = await setUp([video()]);
  for (const body of [{}, { ranges: 'x' }, { ranges: [[1]] }, { ranges: [['0', '9']] }, { ranges: Array(61).fill([0, 1]) }]) assert.equal((await s.as.post(s.at(0) + '/watch').send(body)).status, 422);
});

test('quiz: only the number of right answers, a wait after a miss, and no guessing in parallel', async () => {
  const s = await setUp([text({ quiz })]);
  const send = (body) => s.as.post(s.at(0) + '/quiz').send(body);
  const wrong = { answers: s.answers(0).answers.map((a, i) => (i ? a : { ...a, option: 0 })) };
  assert.equal((await send({ answers: wrong.answers.slice(0, 1) })).status, 422);
  const results = await Promise.all(Array.from({ length: 6 }, () => send(wrong)));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.ok(results.filter((r) => r.status !== 200).every((r) => r.status === 409));
  const { state, passed, correct, total, retryInSeconds } = results.find((r) => r.status === 200).body.data;
  assert.deepEqual([passed, correct, total, retryInSeconds], [false, 1, 2, 60]);
  assert.equal(state.done, false);
  const early = await send(s.answers(0));
  assert.equal(early.status, 409); assert.equal(early.body.code, 'QUIZ_WAIT'); assert.ok(early.body.details.retryInSeconds > 50);
  assert.equal((await LessonProgress.findOne(s.key(0))).quizAttempts, 1);
  await s.wait(0, 61);
  const good = await send(s.answers(0));
  assert.equal(good.body.data.passed, true); assert.equal(good.body.data.state.done, true); assert.equal(good.body.data.status, 'completed');
  assert.equal(await s.certificates(), 1);
  await Promise.all([send(s.answers(0)), send(wrong), s.as.put(s.at(0)).send({ done: true })]);
  assert.equal(await s.certificates(), 1);
});

test('a video with a quiz needs both, in either order', async () => {
  const s = await setUp([video({ quiz })]);
  let res = await s.as.post(s.at(0) + '/quiz').send(s.answers(0));
  assert.equal(res.body.data.passed, true); assert.equal(res.body.data.state.done, false); assert.equal(res.body.data.state.open.length, 1);
  await s.as.post(s.at(0) + '/open'); await s.wait(0, 60);
  res = await s.as.post(s.at(0) + '/watch').send({ ranges: [[0, 95]] });
  assert.equal(res.body.data.state.done, true);
});

test('order: lesson 3 stays closed and hides its content until lessons 1 and 2 are finished', async () => {
  const s = await setUp([text({ quiz }), { title: 'Link', type: 'link', url: 'https://example.test/two' }, video({ quiz })]);
  for (const [method, path, body] of [['put', '', { done: true }], ['post', '/open'], ['post', '/watch', { ranges: [[0, 5]] }], ['post', '/quiz', s.answers(2)]]) {
    const res = await s.as[method](s.at(2) + path).send(body);
    assert.equal(res.status, 409, path); assert.equal(res.body.code, 'LESSON_LOCKED'); assert.deepEqual(res.body.details, ['Finish lesson 1 first']);
  }
  assert.equal(await LessonProgress.countDocuments({ enrollment: s.enrollment._id }), 0);
  let list = await s.lessons();
  assert.deepEqual(list.map((m) => m.state.locked), [false, true, true]);
  assert.deepEqual(Object.keys(list[2]).sort(), ['_id', 'state', 'title', 'type']);
  assert.deepEqual(list[2].state.quiz.questions, []);
  const res = await s.as.post(s.at(0) + '/quiz').send(s.answers(0));
  assert.equal(res.body.data.nextUnlocked, String(s.course.materials[1]._id));
  assert.equal((await s.as.put(s.at(1)).send({ done: true })).status, 200);
  assert.equal((await s.as.put(s.at(1)).send({ done: false })).body.code, 'LESSON_FINAL');
  list = await s.lessons();
  assert.deepEqual(list[2].embed, { provider: 'youtube', id: 'dQw4w9WgXcQ', hash: null });
  assert.equal(list[2].state.quiz.questions.length, 2);
});

test('reading time runs on the server from the first opening', async () => {
  const s = await setUp([text()]);
  let res = await s.as.post(s.at(0) + '/open');
  assert.equal(res.body.data.state.reading.requiredSeconds, 15); assert.equal(res.body.data.state.manual, true);
  assert.equal((await s.as.put(s.at(0)).send({ done: true })).body.code, 'LESSON_NOT_READY');
  await s.wait(0, 16);
  res = await s.as.post(s.at(0) + '/open');
  assert.equal(res.body.data.state.reading.remainingSeconds, 0, 'opening again does not restart it');
  assert.equal(res.body.data.state.done, false);
  assert.equal((await s.as.put(s.at(0)).send({ done: true })).body.data.status, 'completed');
  assert.equal(await s.certificates(), 1);
});

test('another student gets 404 everywhere', async () => {
  const s = await setUp([video({ quiz })]);
  const other = await setUp([text()]);
  const calls = [other.as.get(s.base), other.as.put(s.at(0)).send({ done: true }), other.as.post(s.at(0) + '/open'), other.as.post(s.at(0) + '/watch').send({ ranges: [[0, 5]] }), other.as.post(s.at(0) + '/quiz').send(s.answers(0)),
    other.as.post(`${other.base}/materials/${s.course.materials[0]._id}/open`)];
  for (const res of await Promise.all(calls)) assert.equal(res.status, 404);
  assert.equal((await api.post(s.at(0) + '/watch').send({ ranges: [[0, 5]] })).status, 401);
  assert.equal(await LessonProgress.countDocuments({ enrollment: s.enrollment._id }), 0);
});

test('the right answers never reach a student, partner, visitor, search or export', async () => {
  const admin = await makeAdmin('answers@example.test');
  const s = await setUp([text({ quiz }), video({ quiz })]);
  const { as: partner } = await makePartner('answers-partner@example.test', 'Answer College');
  const seen = [];
  const look = async (who, call) => { const res = await call; assert.ok(res.status < 500, `${who} ${res.status}`); seen.push([who, res.status, res.text ?? '']); };
  await look('course', s.as.get(s.base));
  for (const p of ['dashboard', 'courses', 'exams', 'results', 'certificates', 'profile']) await look(p, s.as.get(`/api/students/${p}`));
  await look('open', s.as.post(s.at(0) + '/open'));
  await look('wrong', s.as.post(s.at(0) + '/quiz').send(s.answers(0, false)));
  await look('early', s.as.post(s.at(0) + '/quiz').send(s.answers(0)));
  await s.wait(0, 61);
  await look('right', s.as.post(s.at(0) + '/quiz').send(s.answers(0)));
  await look('watch', s.as.post(s.at(1) + '/watch').send({ ranges: [[0, 5]] }));
  await look('tick', s.as.put(s.at(0)).send({ done: true }));
  await look('after', s.as.get(s.base));
  await look('admin route', s.as.get(`/api/admin/courses/${s.course._id}`));
  for (const p of ['dashboard', 'courses', 'students', 'certificates']) await look(p, partner.get(`/api/partners/${p}`));
  await look('partner admin', partner.get(`/api/admin/courses/${s.course._id}`));
  await look('public list', api.get('/api/courses')); await look('public', api.get(`/api/courses/${s.course.slug}`));
  await syncSearch('courses', s.course._id);
  assert.ok(!JSON.stringify(await SearchDocument.find({ recordId: s.course._id }).lean()).includes(SECRET));
  for (const who of [s.as, partner, admin]) {
    assert.ok((await who.get(`/api/search?q=${encodeURIComponent(s.course.title)}`)).status === 200);
    await look('search', who.get(`/api/search?q=${SECRET}`));
  }
  for (const format of ['json', 'csv']) await look('export', admin.post('/api/exports').send({ source: 'admin-courses', scope: 'all', format, columns: ['title', 'code'] }).buffer(true));
  await look('export with the column', admin.post('/api/exports').send({ source: 'admin-courses', scope: 'all', format: 'json', columns: ['title', 'materials.quiz'] }));
  await look('admin list', admin.get('/api/admin/courses?limit=100'));
  await look('audit', admin.get('/api/admin/audit-logs?limit=100'));
  for (const [who, status, body] of seen) {
    assert.ok(!body.includes('correctIndex'), `${who} (${status}) names correctIndex`);
    if (!['course', 'open', 'wrong', 'right', 'after', 'tick', 'watch'].includes(who) && who !== 'search') assert.ok(!body.includes(SECRET), `${who} (${status}) shows the options`);
  }
  assert.equal(seen.find(([who]) => who === 'export with the column')[1], 422);
  assert.ok(seen.filter(([who]) => who === 'export').every(([, , body]) => body.includes(s.course.title)));
  assert.equal(seen.filter(([who, status]) => who === 'export' && status === 200).length, 2);
  assert.ok((await admin.get(`/api/admin/courses/${s.course._id}`)).text.includes('correctIndex'), 'staff see the answers');
});

test('courses without the new settings behave as before', async () => {
  const s = await setUp([text(), video(), { title: 'Three', type: 'link', url: 'https://example.test/3' }], undefined);
  await Course.collection.updateOne({ _id: s.course._id }, { $unset: { learning: 1 } }); // as stored before this feature
  const list = await s.lessons();
  assert.deepEqual(list.map((m) => [m.state.locked, m.state.manual, m.state.open.length]), Array(3).fill([false, true, 0]));
  assert.equal(list[0].body, 'Some words to read'); assert.equal(list[1].url, YT);
  let res = await s.as.put(s.at(2)).send({ done: true });
  assert.equal(res.body.data.progressPercent, 33); assert.deepEqual(res.body.data.completedMaterials, [String(s.course.materials[2]._id)]);
  res = await s.as.put(s.at(2)).send({ done: false });
  assert.equal(res.body.data.progressPercent, 0); assert.equal(res.body.data.state.done, false);
  for (const i of [0, 1, 2]) res = await s.as.put(s.at(i)).send({ done: true });
  assert.equal(res.body.data.status, 'completed'); assert.equal(await s.certificates(), 1);
  res = await s.as.put(s.at(0)).send({ done: false });
  assert.deepEqual([res.body.data.progressPercent, res.body.data.status], [67, 'completed']);
});

test('lessons finished at the same moment all count and give one certificate', async () => {
  const s = await setUp([text({ quiz }), text({ quiz }), text({ quiz }), { title: 'L', type: 'link', url: 'https://example.test' }], { ...ALL, inOrder: false });
  const all = await Promise.all([0, 1, 2].flatMap((i) => [0, 1].map(() => s.as.post(s.at(i) + '/quiz').send(s.answers(i)))).concat([0, 1].map(() => s.as.put(s.at(3)).send({ done: true }))));
  assert.ok(all.every((r) => r.status === 200), JSON.stringify(all.map((r) => r.body.message)));
  const e = await s.fresh();
  assert.equal(e.completedMaterials.length, 4); assert.equal(e.progressPercent, 100); assert.equal(e.status, 'completed');
  assert.equal(await s.certificates(), 1);
});

test('staff "Mark complete" still overrides everything', async () => {
  const admin = await makeAdmin('override@example.test');
  const s = await setUp([video({ quiz }), text()]);
  const res = await admin.put(`/api/admin/enrollments/${s.enrollment._id}`).send({ markComplete: true });
  assert.equal(res.status, 200); assert.equal(res.body.data.status, 'completed');
  assert.equal(await s.certificates(), 1);
});

test('staff save lessons with their settings, and finished lessons survive every change', async () => {
  const admin = await makeAdmin('editor@example.test');
  const body = { title: 'Edited', code: 'EDIT-1', certificateTypes: ['completion'], eligibility: { attendance: { totalSessions: 0, thresholdPercent: 75 }, completion: { requiredProgressPercent: 100, minAttendancePercent: 0 }, expert: {} }, materials: [text({ quiz }), video({ durationSeconds: 213.6 }), text()] };
  const plain = await admin.post('/api/admin/courses').send(body);
  assert.equal(plain.status, 201, plain.body.message);
  assert.deepEqual(plain.body.data.learning, { trackVideos: false, inOrder: false, readingTime: false });
  const noLength = await admin.post('/api/admin/courses').send({ ...body, code: 'EDIT-2', learning: ALL, materials: [text(), video({ durationSeconds: undefined })] });
  assert.deepEqual([noLength.status, noLength.body.code], [422, 'VIDEO_LENGTH']); assert.match(noLength.body.message, /Film/);
  const id = plain.body.data._id; const [a, b, c] = plain.body.data.materials;
  assert.equal(b.durationSeconds, 213);
  const { student, as } = await makeStudent('survivor@example.test');
  const e = await Enrollment.create({ student: student._id, course: id, source: 'admin', status: 'active', entitlements: [{ certificateType: 'completion', status: 'active' }] });
  const url = (m) => `/api/students/courses/${e._id}/materials/${m._id}`;
  await as.post(`${url(a)}/quiz`).send({ answers: a.quiz.map((q) => ({ question: q._id, option: q.correctIndex })) });
  await as.put(url(c)).send({ done: true });

  const saved = await admin.put(`/api/admin/courses/${id}`).send({ learning: ALL, materials: [text({ title: 'New first' }), b, { ...a, title: 'Renamed' }, c] });
  assert.equal(saved.status, 200, saved.body.message);
  assert.equal((await admin.put(`/api/admin/courses/${id}`).send({ materials: [{ ...b, durationSeconds: undefined }] })).body.code, 'VIDEO_LENGTH');
  assert.deepEqual(saved.body.data.materials.slice(1).map((m) => m._id), [b._id, a._id, c._id]);
  assert.deepEqual(saved.body.data.materials[2].quiz.map((q) => q._id), a.quiz.map((q) => q._id));
  const states = (await as.get(`/api/students/courses/${e._id}`)).body.data.enrollment.course.materials.map((m) => [m.state.done, m.state.locked]);
  assert.deepEqual(states, [[false, false], [false, true], [true, false], [true, false]]);
  const got = (await admin.get(`/api/admin/courses/${id}`)).body.data.course;
  assert.deepEqual(got.learning, ALL);
  const log = await AuditLog.findOne({ action: 'course.updated', entityId: id }).lean();
  assert.deepEqual([log.before.learning.inOrder, log.after.learning.inOrder], [false, true]);

  const q = (extra) => ({ materials: [text({ quiz: [{ ...quiz[0], ...extra }] })] });
  for (const bad of [q({ correctIndex: 2 }), q({ options: ['same', 'same'] }), q({ options: ['one'] }), q({ options: ['a', ' '] }), q({ text: '' }), { materials: [text({ quiz: Array(6).fill(quiz[0]) })] }, { materials: [video({ durationSeconds: 2 })] }, { materials: [a, a] }, { learning: { inOrder: true } }]) {
    assert.equal((await admin.put(`/api/admin/courses/${id}`).send(bad)).status, 422, JSON.stringify(bad));
  }
});

test('a lesson that is already proven finishes when the rest of its rules are removed', async () => {
  const s = await setUp([video({ quiz })]);
  await s.as.post(s.at(0) + '/open'); await s.wait(0, 60);
  await s.as.post(s.at(0) + '/watch').send({ ranges: [[0, 95]] });
  assert.equal((await s.fresh()).status, 'active');
  await Course.updateOne({ _id: s.course._id }, { $unset: { 'materials.0.quiz': 1 } });
  await recheckCourse(s.course._id);
  assert.equal((await s.fresh()).status, 'completed'); assert.equal(await s.certificates(), 1);
});
