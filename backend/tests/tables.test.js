// featureos:table-standard-format1@1.8.2
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { login, makeAdmin, makeCourse, makePartner, makeStudent, makeUser, models } from './helpers.js';
import { countRows, describeSource, exportRows, querySource, SOURCE_KEYS } from '../services/tables/index.js';
import { SOURCES } from '../services/tables/sources.js';

const { Certificate, Enrollment, Exam, ExamAttempt, ExcelUpload, Lead, Partner, Payment, Pricing, Question, Student, User } = models;
const x = {};
const all = (...conditions) => JSON.stringify({ match: 'all', conditions });
const any = (...conditions) => JSON.stringify({ match: 'any', conditions });
const c = (field, op, value) => ({ field, op, ...(value !== undefined && { value }) });
const collect = async (it) => { const rows = []; for await (const r of it) rows.push(r); return rows; };
const fails = (promise, status, pattern) => assert.rejects(promise, (e) => { assert.equal(e.status, status, e.message); if (pattern) assert.match(e.message, pattern); return true; });
const url = (path, q) => `${path}?${new URLSearchParams(q)}`;
/** Names of the leads matching one filter. */
const leads = async (filter, extra) => (await querySource('admin-leads', x.root, { filter, limit: 100, ...extra })).items.map((l) => l.name).sort();
const orders = async (filter, extra) => (await querySource('admin-payments', x.root, { filter, limit: 100, ...extra })).items.map((p) => p.orderRef);

before(async () => {
  x.admin = await makeAdmin();
  x.root = { user: await User.findOne({ role: 'super_admin' }) };
  const [a, b] = [await makePartner('a@example.test', 'Zeta Academy'), await makePartner('b@example.test', 'alpha Institute')];
  Object.assign(x, { a, b, callerA: { user: await User.findById(a.partner.user), partner: a.partner }, callerB: { user: await User.findById(b.partner.user), partner: b.partner } });
  x.course = await makeCourse({ title: 'Welding' });
  x.course2 = await makeCourse({ title: 'baking', isPublished: false });
  x.course3 = await makeCourse({ title: 'Carving', archivedAt: new Date() });

  await Lead.insertMany([
    { name: 'Anna (A+)', email: 'anna@example.test', phone: '9000000001', organization: 'Acme', source: 'Contact page', enquiryType: 'contact', status: 'new', priority: 'high', createdAt: new Date('2026-03-09T18:30:00Z') },
    { name: 'Ben', email: 'ben@example.test', source: 'Demo', enquiryType: 'demo', status: 'converted', priority: 'low', course: x.course._id, createdAt: new Date('2026-03-09T18:29:59Z') },
    { name: 'Chitra', email: 'chitra@example.test', organization: '', source: 'contact PAGE', enquiryType: 'course', status: 'closed', priority: 'medium', course: x.course2._id, assignedTo: x.root.user._id, followUpAt: new Date(), createdAt: new Date('2026-03-10T18:29:59Z') },
    { name: 'Deleted', email: 'gone@example.test', source: 'Demo', enquiryType: 'demo', deletedAt: new Date() },
  ]);
  const pay = (orderRef, partner, amount, extra) => ({ orderRef, partner: partner._id, purpose: 'student_upload', pricingSnapshot: {}, amount, ...extra });
  await Payment.insertMany([
    pay('O1', a.partner, 100_050, { status: 'successful', paidAt: new Date(), needsReview: 'Check this' }), pay('O2', b.partner, 50_000), pay('O3', a.partner, 200_000), pay('O4', b.partner, 100_050, { status: 'failed' }),
  ]);
  const names = ['bala', 'Asha', 'Chetan', 'asha'];
  x.students = await Student.insertMany(names.map((name, i) => ({ user: x.course._id.constructor.createFromTime(i + 1), name, email: `s${i}@example.test`, source: 'partner', isActive: i !== 2 })));
  await Enrollment.insertMany(x.students.map((s, i) => ({
    student: s._id, course: (i % 2 ? x.course2 : x.course)._id, partner: [a.partner._id, a.partner._id, b.partner._id, null][i], source: 'partner', status: 'active', progressPercent: i * 25,
    entitlements: [{ certificateType: i % 2 ? 'expert' : 'completion', status: 'active' }], createdAt: new Date('2026-01-01'),
  })));
  await Certificate.insertMany(x.students.map((s, i) => ({
    certificateId: `CERT-${i}`, student: s._id, course: x.course._id, enrollment: s._id, partner: [a.partner._id, a.partner._id, b.partner._id, null][i], type: 'completion',
    studentName: s.name, courseName: 'Welding', organizationName: 'Org', issueDate: new Date('2026-02-01'), source: 'automatic', fileKey: 'secret/key.pdf',
  })));

  const file = (partner, name, rows, extra) => ({ partner: partner._id, originalName: name, fileHash: name, status: 'preview', totalRows: rows.length, rows, ...extra });
  const line = (rowNumber, name, email, extra) => ({ rowNumber, name, email, phone: '', course: 'Welding', certificateType: 'completion', ...extra });
  const [ua, ub, done] = await ExcelUpload.create([
    file(a.partner, 'a.xlsx', [line(2, 'Zubin', 'z@example.test'), line(3, '', 'nope'), line(4, 'arun', 'arun@example.test'), line(5, 'Bina', 'bina@example.test', { certificateType: 'gold' })]),
    file(b.partner, 'b.xlsx', [line(2, 'Secret', 'secret@example.test')]), file(b.partner, 'done.xlsx', [], { status: 'confirmed' }),
  ], { ordered: true });
  const exam = (title) => ({ title, course: x.course._id, passingPercent: 50, questionCount: 1, durationMinutes: 10, maxAttempts: 1, archivedAt: new Date() });
  const [e1, e2] = await Exam.insertMany([exam('Old one'), exam('Old two')]);
  const [q1, q2, q3] = await Question.create([{ exam: e1._id, text: 'Two plus two?', options: ['three', 'four'], correctIndex: 1, marks: 5 }, { exam: e1._id, text: 'A colour?', options: ['blue', 'dog'], correctIndex: 0 }, { exam: e2._id, text: 'Other exam', options: ['x', 'y'], correctIndex: 0 }], { ordered: true });
  const price = (await x.admin.post('/api/admin/pricing').send({ name: 'Registration', kind: 'partner_registration', valueType: 'flat', value: 100 })).body.data;
  await x.admin.put(`/api/admin/pricing/${price._id}`).send({ value: 150 });
  const o1 = await Payment.findOneAndUpdate({ orderRef: 'O1' }, { refundedAmount: 1500, refunds: [{ key: 'internal-key', amount: 1000, reason: 'Duplicate', by: x.root.user._id, at: new Date('2026-04-01') }, { key: 'k2', amount: 500, reason: 'Goodwill', at: new Date('2026-04-02') }] }, { returnDocument: 'after' });
  const enrolled = await Enrollment.find().sort({ _id: 1 });
  await Payment.updateOne({ orderRef: 'O1' }, { items: [{ enrollment: enrolled[0]._id, certificateType: 'completion' }] });
  await Payment.updateOne({ orderRef: 'O2' }, { items: [{ enrollment: enrolled[2]._id, certificateType: 'completion' }] });
  Object.assign(x, { upload: String(ua._id), uploadB: String(ub._id), doneUpload: done, exam: String(e1._id), exam2: String(e2._id), questions: [q1, q2, q3].map((q) => String(q._id)), price: price._id, refunded: String(o1._id) });
});

test('every source describes itself and answers; nothing sensitive is a column', async () => {
  const { student, as } = await makeStudent('own@example.test', 'Own Student');
  x.studentCaller = { user: await User.findById(student.user), student };
  x.asStudent = as;
  const callers = { admin: x.root, partner: x.callerA, student: x.studentCaller, my: x.callerA, upload: x.callerA };
  const parents = { 'admin-exam-questions': { exam: x.exam }, 'admin-price-history': { price: x.price }, 'admin-payment-refunds': { payment: x.refunded }, 'upload-rows': { upload: x.upload } };
  assert.equal(SOURCE_KEYS.length, 27);
  for (const key of SOURCE_KEYS) {
    const caller = callers[key.split('-')[0]]; const params = parents[key];
    assert.deepEqual(describeSource(key, caller).required, Object.keys(params ?? {}), key);
    const info = describeSource(key, caller);
    assert.ok(info.name && info.itemsLabel && info.columns.length, key);
    assert.equal(new Set(info.columns.map((k) => k.key)).size, info.columns.length, `${key} has unique columns`);
    assert.doesNotMatch(JSON.stringify(SOURCES[key].columns.map((k) => k.path)), /hash|token|fileKey|signature/i, key);
    // Every column can be sorted, filtered, searched and exported without an error.
    for (const k of info.columns) {
      if (k.sortable) await querySource(key, caller, { params, sort: `${k.key}:desc` });
      if (k.searchable) await querySource(key, caller, { params, search: 'a', searchField: k.key });
      const [op, value] = { text: ['not_equals', 'x'], number: ['ne', 1], money: ['gte', 0], percent: ['lt', 5], date: ['last_days', 7], datetime: ['not_empty'], enum: ['not_in', [k.options?.[0].value]], boolean: ['is', true] }[k.type];
      if (k.filterable) await querySource(key, caller, { params, filter: all(c(k.key, op, value)) });
    }
    assert.equal((await collect(exportRows(key, caller, { params }))).length, await countRows(key, caller, { params }), key);
  }
});

test('text operators', async () => {
  const [A, B, C] = ['Anna (A+)', 'Ben', 'Chitra'];
  for (const [field, op, value, expected] of [
    ['name', 'contains', '(a+', [A]], ['name', 'not_contains', 'n', [C]], ['name', 'equals', 'BEN', [B]], ['name', 'not_equals', 'ben', [A, C]],
    ['name', 'starts_with', 'an', [A]], ['name', 'ends_with', 'A', [C]], ['name', 'contains', '.*', []],
    ['organization', 'empty', undefined, [B, C]], ['organization', 'not_empty', undefined, [A]], ['organization', 'not_contains', 'acme', [B, C]],
  ]) assert.deepEqual(await leads(all(c(field, op, value))), expected, `${field} ${op} ${value}`);
});

test('text operators on a referenced document, over missing references too', async () => {
  const [A, B, C] = ['Anna (A+)', 'Ben', 'Chitra'];
  for (const [op, value, expected] of [
    ['contains', 'weld', [B]], ['not_contains', 'weld', [A, C]], ['equals', 'Baking', [C]], ['not_equals', 'baking', [A, B]], ['starts_with', 'w', [B]], ['ends_with', 'ing', [B, C]], ['empty', undefined, [A]], ['not_empty', undefined, [B, C]],
  ]) assert.deepEqual(await leads(all(c('course', op, value))), expected, `course ${op}`);
});

test('number and money operators; money is typed in rupees', async () => {
  for (const [op, value, expected] of [
    ['eq', 1000.5, ['O1', 'O4']], ['ne', '1000.50', ['O2', 'O3']], ['gt', 1000.5, ['O3']], ['gte', 1000.5, ['O1', 'O3', 'O4']], ['lt', 1000.5, ['O2']], ['lte', 1000.5, ['O1', 'O2', 'O4']],
    ['between', [500, 1000.5], ['O1', 'O2', 'O4']], ['empty', undefined, []], ['not_empty', undefined, ['O1', 'O2', 'O3', 'O4']],
  ]) assert.deepEqual((await orders(all(c('amount', op, value)))).sort(), expected, `amount ${op}`);
  assert.equal(await countRows('admin-enrollments', x.root, { filter: all(c('progressPercent', 'between', [25, 50])) }), 2);
});

test('date operators use Indian days', async () => {
  const [A, B, C] = ['Anna (A+)', 'Ben', 'Chitra'];
  for (const [op, value, expected] of [
    ['on', '2026-03-10', [A, C]], ['on', '2026-03-09', [B]], ['before', '2026-03-10', [B]], ['after', '2026-03-09', [A, C]], ['after', '2026-03-10', []], ['between', ['2026-03-09', '2026-03-10'], [A, B, C]],
  ]) assert.deepEqual(await leads(all(c('createdAt', op, value))), expected, `createdAt ${op} ${value}`);
  assert.deepEqual(await leads(all(c('followUpAt', 'last_days', 1))), [C]);
  assert.deepEqual(await leads(all(c('followUpAt', 'empty'))), [A, B]);
  assert.deepEqual(await leads(all(c('followUpAt', 'not_empty'))), [C]);
});

test('enum and boolean operators, including worked-out statuses', async () => {
  assert.deepEqual(await leads(all(c('status', 'in', ['new', 'closed']))), ['Anna (A+)', 'Chitra']);
  assert.deepEqual(await leads(all(c('status', 'not_in', ['new', 'closed']))), ['Ben']);
  const courses = async (input) => (await querySource('admin-courses', x.root, input)).items.map((k) => k.title).sort();
  assert.deepEqual(await courses({}), ['Welding', 'baking']);
  assert.deepEqual(await courses({ filter: all(c('status', 'in', ['archived', 'draft'])) }), ['Carving', 'baking']);
  assert.deepEqual(await courses({ filter: all(c('status', 'not_in', ['archived'])) }), ['Welding', 'baking']);
  assert.deepEqual(await courses({ params: { status: 'archived' } }), ['Carving']);
  assert.equal(await countRows('admin-students', x.root, { filter: all(c('status', 'in', ['inactive'])) }), 1);
  assert.equal(await countRows('admin-certificates', x.root, { filter: all(c('type', 'in', ['expert'])) }), 0);
  assert.equal(await countRows('admin-enrollments', x.root, { filter: all(c('certificateTypes', 'in', ['expert'])) }), 2);
  assert.equal(await countRows('my-logins', x.callerA, { filter: all(c('success', 'is', true)) }), 1);
  assert.equal(await countRows('my-logins', x.callerA, { filter: all(c('success', 'is', false)) }), 0);

  const day = 86_400_000; const rule = (name, extra) => ({ name, kind: 'course_fee', valueType: 'flat', value: 10, ...extra });
  await Pricing.insertMany([rule('Live'), rule('Off', { isActive: false }), rule('Soon', { effectiveFrom: new Date(Date.now() + day) }), rule('Ended', { effectiveFrom: new Date(Date.now() - 2 * day), effectiveTo: new Date(Date.now() - day) })]);
  for (const [state, name] of [['live', 'Live'], ['off', 'Off'], ['scheduled', 'Soon'], ['ended', 'Ended']]) {
    const found = await collect(exportRows('admin-pricing', x.root, { filter: all(c('state', 'in', [state]), c('kind', 'in', ['course_fee'])), columns: ['name', 'state'] }));
    assert.deepEqual(found, [{ name, state }]);
  }
  const order = (await querySource('admin-pricing', x.root, { sort: 'state:asc', filter: all(c('kind', 'in', ['course_fee'])) })).items.map((r) => r.name);
  assert.deepEqual(order, ['Live', 'Soon', 'Ended', 'Off']);
});

test('nested any/all groups', async () => {
  const nested = { match: 'any', conditions: [c('name', 'equals', 'ben'), { match: 'all', conditions: [c('status', 'in', ['new', 'closed']), { match: 'any', conditions: [c('course', 'contains', 'bak'), c('priority', 'in', ['low'])] }] }] };
  assert.deepEqual(await leads(JSON.stringify(nested)), ['Ben', 'Chitra']);
  assert.deepEqual(await leads(nested), ['Ben', 'Chitra'], 'an object works like a string');
  assert.deepEqual(await leads(any()), ['Anna (A+)', 'Ben', 'Chitra'], 'an empty group changes nothing');
  assert.deepEqual(await leads(any(c('name', 'equals', 'deleted'), c('status', 'in', ['new']))), ['Anna (A+)'], 'deleted rows stay hidden');
});

test('sorting: several columns, referenced fields, case, and stable pages', async () => {
  assert.deepEqual(await orders(undefined, { sort: 'amount:desc,orderRef:desc' }), ['O3', 'O4', 'O1', 'O2']);
  assert.deepEqual(await orders(undefined, { sort: 'partner:asc,amount:desc' }), ['O4', 'O2', 'O3', 'O1']);
  const names = async (q) => (await querySource('admin-enrollments', x.root, q)).items.map((e) => e.student.name);
  assert.deepEqual((await names({ sort: 'student:asc' })).map((n) => n.toLowerCase()), ['asha', 'asha', 'bala', 'chetan']);
  assert.deepEqual(await names({ sort: 'student:desc', page: 2, limit: 1 }), ['bala'], 'sorted over the whole list, not one page');
  assert.deepEqual(await names({ sort: 'course:asc,progressPercent:desc' }), ['asha', 'Asha', 'Chetan', 'bala']);
  assert.deepEqual((await querySource('admin-leads', x.root, { sort: 'priority:asc' })).items.map((l) => l.priority), ['low', 'medium', 'high']);
  // All four enrollments share createdAt, so only the _id tiebreak keeps pages apart.
  const pages = []; for (const page of [1, 2, 3, 4]) pages.push(...(await querySource('admin-enrollments', x.root, { page, limit: 1 })).items.map((e) => String(e._id)));
  assert.equal(new Set(pages).size, 4);
});

test('counted columns filter and sort on the server', async () => {
  const exam = (title) => ({ title, course: x.course._id, passingPercent: 50, questionCount: 1, durationMinutes: 10, maxAttempts: 1 });
  const [e1, e2] = await Exam.insertMany([exam('Theory'), exam('Practice')]);
  await Question.insertMany([1, 2].map((n) => ({ exam: e2._id, text: `Q${n}`, options: ['a', 'b'], correctIndex: 0 })));
  const run = async (q) => (await querySource('admin-exams', x.root, q)).items.map((e) => [e.title, e.questionsAdded, e.course.title]);
  assert.deepEqual(await run({ sort: 'questionsAdded:desc' }), [['Practice', 2, 'Welding'], ['Theory', 0, 'Welding']]);
  assert.deepEqual(await run({ filter: all(c('questionsAdded', 'ne', 2)) }), [['Theory', 0, 'Welding']]);
  assert.deepEqual(await collect(exportRows('admin-exams', x.root, { sort: 'title:asc', columns: ['title', 'questionsAdded', 'course', 'status'] })),
    [{ title: 'Practice', questionsAdded: 2, course: 'Welding', status: 'draft' }, { title: 'Theory', questionsAdded: 0, course: 'Welding', status: 'draft' }]);

  const attempt = (n, extra) => ({ exam: e1._id, student: x.students[0]._id, enrollment: x.course._id, attemptNumber: n, passingPercent: 50, startedAt: new Date(), expiresAt: new Date(), submittedAt: new Date(), status: 'submitted', ...extra });
  await ExamAttempt.insertMany([attempt(1, { passed: false, percentage: 10 }), attempt(2, { passed: true, percentage: 90 }), attempt(3, { status: 'in_progress', submittedAt: undefined })]);
  const results = await querySource('admin-exam-results', x.root, { filter: all(c('course', 'equals', 'welding'), c('passed', 'is', true)) });
  assert.deepEqual([results.total, results.items[0].percentage, results.items[0].student.name, results.items[0].questions], [1, 90, 'bala', undefined]);
  assert.equal(await countRows('admin-exam-results', x.root), 2);
});

test('search uses every searchable column, or only the chosen one', async () => {
  assert.equal(await countRows('admin-leads', x.root, { search: 'acme' }), 1);
  assert.equal(await countRows('admin-leads', x.root, { search: 'acme', searchField: 'name' }), 0);
  assert.equal(await countRows('admin-leads', x.root, { search: 'weld', searchField: 'course' }), 1);
  assert.equal(await countRows('admin-enrollments', x.root, { search: 'S2@EXAMPLE' }), 1);
  await fails(querySource('admin-leads', x.root, { search: 'a', searchField: 'status' }), 422, /cannot be searched/);
  await fails(querySource('admin-leads', x.root, { search: 'a', searchField: 'deletedAt' }), 422, /no column/);
});

test('a filter can never reach another partner\'s or student\'s rows', async () => {
  const wide = any(c('studentName', 'not_equals', 'nobody'), c('status', 'not_in', ['revoked']));
  assert.equal(await countRows('partner-certificates', x.callerA, { filter: wide }), 2);
  assert.equal(await countRows('partner-certificates', x.callerB, { filter: wide }), 1);
  assert.equal(await countRows('partner-certificates', x.callerA, { params: { partner: String(x.b.partner._id) } }), 2, 'the partner filter is ignored, as before');
  assert.equal(await countRows('partner-students', x.callerA, { search: 'chetan' }), 0);
  assert.equal(await countRows('partner-students', x.callerA, { filter: any(c('student', 'equals', 'chetan'), c('email', 'contains', 's2@')) }), 0);
  assert.deepEqual((await orders(undefined, {})).length, 4);
  const theirs = await Payment.findOne({ partner: x.b.partner._id });
  assert.equal(await countRows('partner-payments', x.callerA, { ids: [String(theirs._id)] }), 0);
  assert.equal((await collect(exportRows('partner-payments', x.callerA, { filter: any(c('amount', 'gte', 0)) }))).length, 2);
  assert.equal(await countRows('student-certificates', x.studentCaller, { filter: any(c('type', 'not_in', ['expert'])) }), 0);
  assert.equal(await countRows('student-results', x.studentCaller, { filter: any(c('attemptNumber', 'gte', 0)) }), 0);

  const list = (await x.a.as.get(url('/api/partners/certificates', { filter: wide, sort: 'studentName:asc' }))).body;
  assert.deepEqual([list.meta.total, list.data.map((k) => k.studentName), list.data[0].fileKey], [2, ['Asha', 'bala'], undefined]);
  assert.equal((await x.asStudent.get(url('/api/students/certificates', { filter: all(c('type', 'not_in', ['expert'])) }))).body.data.length, 0);
});

test('permissions: wrong role, missing permission, missing profile, locked columns', async () => {
  const limited = { user: await makeUser('admin', 'limited@example.test', { permissions: ['certificates.view'] }) };
  await fails(querySource('admin-leads', limited, {}), 403);
  await fails(querySource('admin-staff', limited, {}), 403);
  await fails(querySource('admin-certificates', x.callerA, {}), 403);
  await fails(querySource('partner-payments', x.root, {}), 403);
  await fails(querySource('partner-payments', { user: x.callerA.user }, {}), 403);
  await fails(querySource('student-results', x.callerA, {}), 403);
  await fails(querySource('my-logins', {}, {}), 403);
  await fails(querySource('nope', x.root, {}), 404);
  await fails(querySource('constructor', x.root, {}), 404);
  assert.throws(() => describeSource('admin-leads', limited), { status: 403 });

  const email = describeSource('admin-certificates', limited).columns.find((k) => k.key === 'studentEmail');
  assert.deepEqual([email.locked, email.filterable, email.sortable], [true, false, false]);
  for (const q of [{ filter: all(c('studentEmail', 'contains', 's1')) }, { sort: 'studentEmail' }, { search: 's1', searchField: 'studentEmail' }]) await fails(querySource('admin-certificates', limited, q), 403, /Student email/);
  await fails(collect(exportRows('admin-certificates', limited, { columns: ['studentEmail'] })), 403);
  assert.ok(!('studentEmail' in (await collect(exportRows('admin-certificates', limited)))[0]));
  assert.equal(describeSource('admin-certificates', x.root).columns.find((k) => k.key === 'studentEmail').locked, false);
});

test('invalid input is refused with a sentence', async () => {
  const deep = { match: 'all', conditions: [{ match: 'all', conditions: [{ match: 'all', conditions: [{ match: 'all', conditions: [] }] }] }] };
  for (const [q, pattern] of [
    [{ filter: '{nope' }, /not valid JSON/], [{ filter: '[]' }, /filter group/], [{ filter: deep }, /3 levels/], [{ filter: { match: 'none', conditions: [] } }, /all or any/],
    [{ filter: any(...Array.from({ length: 31 }, () => c('name', 'equals', 'a'))) }, /at most 30/],
    [{ filter: { match: 'all', conditions: [0, 1].map(() => ({ match: 'all', conditions: Array.from({ length: 16 }, () => c('name', 'equals', 'a')) })) } }, /at most 30/],
    [{ filter: all(c('passwordHash', 'contains', 'a')) }, /no column called "passwordHash"/], [{ filter: all(c('__proto__', 'contains', 'a')) }, /no column/], [{ filter: all(c('deletedAt', 'not_empty')) }, /no column/],
    [{ filter: all(c('name', 'gt', 'a')) }, /"gt" cannot be used to filter "Name"/], [{ filter: all(c('name', 'constructor', 'a')) }, /cannot be used/],
    [{ filter: all(c('name', 'contains', { $ne: null })) }, /Enter some text/], [{ filter: all({ ...c('name', 'contains', 'a'), $where: '1' }) }, /needs a field/],
    [{ filter: all(c('status', 'in', ['hacked'])) }, /not an option/], [{ filter: all(c('status', 'in', [])) }, /at least one/], [{ filter: all(c('status', 'in', [{ $gt: '' }])) }, /not an option/],
    [{ filter: all(c('createdAt', 'on', '2026-02-30')) }, /YYYY-MM-DD/], [{ filter: all(c('createdAt', 'between', ['2026-02-03', '2026-02-01'])) }, /must not be after/], [{ filter: all(c('createdAt', 'last_days', 0)) }, /3650/],
    [{ sort: 'name:up' }, /not a sort/], [{ sort: 'nope:asc' }, /no column/], [{ sort: 'name,email,phone,status,source,course' }, /at most 5/],
    [{ params: { deletedAt: 'x' } }, /no filter called/], [{ params: { status: 'hacked' } }, /./], [{ params: { assignedTo: { $ne: null } } }, /./], [{ ids: ['x'] }, /identifier/], [{ limit: 101 }, /./],
  ]) await fails(querySource('admin-leads', x.root, q), 422, pattern);
  await fails(querySource('admin-payments', x.root, { filter: all(c('amount', 'eq', 'ten')) }), 422, /Enter a number for "Amount"/);
  await fails(collect(exportRows('admin-leads', x.root, { columns: ['nope'] })), 422);
  await fails(collect(exportRows('admin-leads', x.root, { columns: [] })), 422);

  assert.equal((await x.admin.get(url('/api/admin/leads', { filter: all(c('nope', 'equals', 'a')) }))).status, 422);
  assert.equal((await x.admin.get('/api/admin/leads?$where=1')).status, 400, 'operators in the address are still refused');
  assert.equal((await x.admin.get('/api/admin/leads?limit=101')).status, 422);
});

test('exportRows gives raw values in a fixed order', async () => {
  const run = () => collect(exportRows('admin-enrollments', x.root, { sort: 'createdAt:asc' }));
  const [first, second] = [await run(), await run()];
  assert.equal(first.length, 4);
  assert.deepEqual(first, second);
  assert.deepEqual(first.map((r) => r.email), ['s0@example.test', 's1@example.test', 's2@example.test', 's3@example.test'], 'equal dates fall back to _id');
  const [row] = await collect(exportRows('admin-payments', x.root, { columns: ['partner', 'amount', 'createdAt', 'method', 'partnerEmail'], filter: all(c('orderRef', 'equals', 'O1')) }));
  assert.deepEqual(Object.keys(row), ['partner', 'amount', 'createdAt', 'method', 'partnerEmail'], 'columns keep the asked order');
  assert.deepEqual([row.partner, row.amount, row.createdAt instanceof Date, row.method, row.partnerEmail], ['Zeta Academy', 100_050, true, null, 'a@example.test']);
  const ids = (await Payment.find({ orderRef: { $in: ['O1', 'O3'] } })).map((p) => String(p._id));
  assert.deepEqual((await collect(exportRows('admin-payments', x.root, { ids, sort: 'orderRef:desc', columns: ['orderRef'] }))).map((r) => r.orderRef), ['O3', 'O1']);

  // More than one batch, ordered by a referenced field.
  const many = await Lead.insertMany(Array.from({ length: 1203 }, (_, i) => ({ name: `Bulk ${i}`, email: 'bulk@example.test', source: 'Bulk', enquiryType: 'demo', course: (i % 2 ? x.course : x.course2)._id })));
  const bulk = await collect(exportRows('admin-leads', x.root, { params: { source: 'Bulk' }, sort: 'course:asc', columns: ['name', 'course'] }));
  assert.equal(new Set(bulk.map((r) => r.name)).size, many.length);
  assert.deepEqual([bulk[0].course, bulk[601].course, bulk[602].course, bulk.at(-1).course], ['baking', 'baking', 'Welding', 'Welding']);
  await Lead.deleteMany({ source: 'Bulk' });
});

test('sources that belong to a parent need it, and check it', async () => {
  const none = String(x.course._id);
  for (const [key, name] of [['admin-exam-questions', 'exam'], ['admin-price-history', 'price'], ['admin-payment-refunds', 'payment'], ['upload-rows', 'upload']]) {
    await fails(querySource(key, x.root, {}), 422, /^Choose an? .+ first$/);
    await fails(countRows(key, x.root, { params: { [name]: '' } }), 422);
    await fails(querySource(key, x.root, { ids: ['0'.repeat(24)] }), 422);
    await fails(querySource(key, x.root, { params: { [name]: none } }), 404);
    await fails(collect(exportRows(key, x.root, { params: { [name]: none } })), 404);
    await fails(querySource(key, x.root, { params: { [name]: { $ne: null } } }), 422);
    await fails(querySource(key, x.studentCaller, { params: { [name]: none } }), 403);
  }
});

test('upload rows: only staff and the partner who sent the file', async () => {
  const params = { upload: x.upload };
  const names = async (caller, q) => (await querySource('upload-rows', caller, { params, ...q })).items.map((r) => r.name);
  assert.deepEqual(await names(x.callerA), ['Zubin', '', 'arun', 'Bina']);
  assert.deepEqual(await names(x.root, { sort: 'name:asc' }), ['', 'arun', 'Bina', 'Zubin']);
  assert.deepEqual(await names(x.callerA, { sort: 'name:desc', page: 2, limit: 3 }), ['']);
  assert.deepEqual(await names(x.callerA, { params: { ...params, valid: 'false' } }), ['', 'Bina']);
  assert.deepEqual(await names(x.callerA, { search: 'ARUN' }), ['arun']);
  assert.deepEqual(await names(x.callerA, { filter: any(c('name', 'empty'), c('problems', 'contains', 'certificate type')) }), ['', 'Bina']);
  assert.deepEqual(await names(x.callerA, { filter: all(c('valid', 'is', true), c('rowNumber', 'between', [3, 9])) }), ['arun']);
  assert.deepEqual(await names(x.callerA, { filter: all(c('certificateType', 'not_equals', 'completion')) }), ['Bina']);
  for (const read of [querySource, countRows, (...a) => collect(exportRows(...a))]) {
    await fails(read('upload-rows', x.callerB, { params }), 404);
    await fails(read('upload-rows', x.callerB, { params, ids: ['2'.padStart(24, '0')] }), 404);
  }
  await fails(querySource('upload-rows', { user: await makeUser('admin', 'noparts@example.test', { permissions: ['students.view'] }) }, { params }), 403);
  assert.deepEqual(await collect(exportRows('upload-rows', x.callerA, { params, ids: ['4'.padStart(24, '0')], columns: ['rowNumber', 'name', 'certificateType', 'valid'] })), [{ rowNumber: 4, name: 'arun', certificateType: 'Completion', valid: true }]);
  assert.equal((await x.b.as.get(`/api/partners/uploads/${x.upload}/rows`)).status, 404);
  const page = (await x.a.as.get(`/api/partners/uploads/${x.upload}/rows?valid=true&limit=1`)).body;
  assert.deepEqual([page.meta.total, page.data.length], [2, 1]);
});

test('exam questions carry the answers, so only exam staff read them', async () => {
  const run = (q) => collect(exportRows('admin-exam-questions', x.root, { params: { exam: x.exam }, columns: ['text', 'options', 'answer', 'marks'], ...q }));
  assert.deepEqual(await run(), [{ text: 'Two plus two?', options: 'three; four', answer: 'four', marks: 5 }, { text: 'A colour?', options: 'blue; dog', answer: 'blue', marks: 1 }]);
  assert.deepEqual((await run({ sort: 'answer:asc' })).map((r) => r.answer), ['blue', 'four']);
  assert.deepEqual((await run({ filter: all(c('answer', 'equals', 'FOUR')) })).map((r) => r.answer), ['four']);
  assert.deepEqual(await run({ ids: [x.questions[2]] }), [], 'a question of another exam is not included');
  for (const caller of [x.callerA, x.studentCaller, { user: await makeUser('admin', 'noexams@example.test', { permissions: ['courses.manage', 'students.manage'] }) }]) {
    await fails(querySource('admin-exam-questions', caller, { params: { exam: x.exam } }), 403);
    assert.throws(() => describeSource('admin-exam-questions', caller), { status: 403 });
  }
  assert.equal((await x.asStudent.get(`/api/admin/exams/${x.exam}/questions`)).status, 403);
  assert.equal((await x.admin.get(`/api/admin/exams/${x.exam}/questions?exam=${x.exam2}`)).status, 200);
});

test('price history and refunds', async () => {
  const history = await collect(exportRows('admin-price-history', x.root, { params: { price: x.price }, columns: ['change', 'price', 'changedBy', 'active'] }));
  assert.deepEqual(history, [{ change: 'updated', price: 150, changedBy: 'Test User', active: true }, { change: 'created', price: 100, changedBy: 'Test User', active: true }]);
  const old = (await x.admin.get(`/api/admin/pricing/${x.price}/history`)).body.data;
  assert.deepEqual([old.length, old[0].snapshot.value, old[0].changedBy.name], [2, 150, 'Test User']);
  const params = { payment: x.refunded };
  const refunds = async (q) => (await collect(exportRows('admin-payment-refunds', x.root, { params, columns: ['reason', 'amount', 'by'], ...q })));
  assert.deepEqual(await refunds({ sort: 'amount:asc' }), [{ reason: 'Goodwill', amount: 500, by: null }, { reason: 'Duplicate', amount: 1000, by: 'Test User' }]);
  assert.equal((await refunds({ filter: all(c('amount', 'gte', 10)) })).length, 1, 'rupees');
  assert.equal((await refunds({ params: { ...params, from: '2026-04-02' } })).length, 1);
  const { items } = await querySource('admin-payment-refunds', x.root, { params });
  assert.ok(!JSON.stringify(items).includes('internal-key'));
  assert.equal((await refunds({ ids: [String(items[1]._id)] }))[0].reason, 'Goodwill');
  await fails(querySource('admin-payment-refunds', x.callerA, { params }), 403);
  await fails(querySource('admin-price-history', x.callerA, { params: { price: x.price } }), 403);
});

test('uploads, courses, devices, and the student and partner params', async () => {
  const files = async (q) => (await querySource('admin-uploads', x.root, q)).items;
  assert.deepEqual((await files({})).map((u) => u.originalName), ['done.xlsx'], 'drafts stay with the partner');
  assert.equal((await files({ params: { status: 'preview' } })).length, 2);
  assert.equal((await files({ params: { partner: String(x.a.partner._id) } })).length, 0);
  assert.ok(!('fileHash' in (await files({}))[0]) && !('rows' in (await files({}))[0]));
  await fails(querySource('admin-uploads', x.callerA, {}), 403);

  const only = await makeCourse({ title: 'Only for B', partnerAccess: 'assigned', assignedPartners: [x.b.partner._id] });
  const open = async (caller) => (await querySource('partner-courses', caller, {})).items.map((k) => k.title);
  assert.deepEqual(await open(x.callerA), ['Welding']);
  assert.deepEqual(await open(x.callerB), ['Only for B', 'Welding']);
  await fails(querySource('partner-courses', x.root, {}), 403);
  const plainList = (await x.a.as.get('/api/partners/courses')).body.data;
  assert.deepEqual(Object.keys(plainList[0]).sort(), ['_id', 'certificateTypes', 'code', 'title']);
  await only.deleteOne();

  const devices = (await x.a.as.get('/api/auth/sessions')).body.data;
  assert.ok(devices.length >= 1 && devices.filter((d) => d.current).length === 1);
  assert.doesNotMatch(JSON.stringify([devices, (await x.a.as.get('/api/auth/security')).body.data, await collect(exportRows('my-devices', x.callerA))]), /hash/i);
  assert.equal(await countRows('my-devices', x.callerA, { filter: any(c('userAgent', 'empty'), c('userAgent', 'not_empty')) }), devices.length);
  assert.equal(await countRows('my-devices', x.callerA, { ids: [String((await models.Session.findOne({ user: x.root.user._id }))._id)] }), 0, 'nobody else\'s devices');
  await fails(querySource('my-devices', {}, {}), 403);
  assert.ok((await x.a.as.get('/api/auth/logins')).body.meta.total >= 1);

  const student = String(x.students[0]._id);
  assert.equal(await countRows('admin-enrollments', x.root, { params: { student } }), 1);
  assert.equal(await countRows('admin-enrollments', x.root, { params: { partner: String(x.a.partner._id) } }), 2);
  assert.deepEqual((await querySource('admin-payments', x.root, { params: { student } })).items.map((p) => p.orderRef), ['O1']);
  assert.equal(await countRows('partner-payments', x.callerA, { params: { student: String(x.students[2]._id) } }), 0);
  await x.admin.put(`/api/admin/partners/${x.b.partner._id}`).send({ address: 'New address' });
  assert.equal(await countRows('admin-audit', x.root, { params: { partner: String(x.b.partner._id) } }), 1);
  assert.equal(await countRows('admin-audit', x.root, { params: { partner: String(x.a.partner._id) } }), 0);
});

test('list endpoints keep their answers and their old parameters', async () => {
  const get = async (path) => { const r = await x.admin.get(path); assert.equal(r.status, 200, `${path} ${r.body.message}`); return r.body; };
  const list = await get('/api/admin/students?limit=2');
  assert.deepEqual(list.meta, { total: 5, page: 1, limit: 2, pages: 3 });
  assert.deepEqual(Object.keys(list), ['success', 'data', 'meta']);
  assert.equal((await get(`/api/admin/students?partner=${x.a.partner._id}`)).meta.total, 2);
  assert.equal((await get(`/api/admin/students?partner=${x.a.partner._id}&course=${x.course._id}&status=active&search=BAL`)).meta.total, 1);
  assert.equal((await get('/api/admin/leads?source=Contact%20page&sort=name:asc')).meta.total, 1, 'a sort does not change what a filter matches');
  assert.equal((await get('/api/admin/leads?from=2026-03-10&to=2026-03-10')).meta.total, 2, 'from and to are Indian days');
  assert.equal((await get('/api/admin/courses?status=draft')).meta.total, 1);
  assert.equal((await get(`/api/admin/audit-logs?entityType=Partner&actor=${x.root.user._id}`)).meta.total, 1);
  const staff = await get('/api/admin/staff');
  assert.equal(staff.data[0].role, 'super_admin');
  assert.deepEqual(Object.keys(staff.data[0]).filter((k) => /password|token/i.test(k)), []);
  const cert = (await get('/api/admin/certificates?limit=1')).data[0];
  assert.ok(!('fileKey' in cert) && cert.partner !== undefined);
  for (const path of ['partners', 'enrollments', 'exams', 'exams/results', 'certificates/verifications', 'pricing', 'payments']) await get(`/api/admin/${path}`);
  const csv = await x.admin.get(url('/api/admin/certificates/export', { format: 'csv', filter: all(c('studentName', 'equals', 'bala')) })).buffer(true).parse((r, cb) => { let s = ''; r.on('data', (d) => { s += d; }); r.on('end', () => cb(null, s)); });
  assert.equal(csv.body.trim().split('\n').length, 2, 'the older export follows the same filter');
  const as = await login('own@example.test');
  const results = (await as.get('/api/students/results')).body;
  assert.ok(Array.isArray(results.data));
  assert.equal((await as.get('/api/auth/security')).body.data.history.length, 2);
  assert.equal(await Partner.countDocuments(), 2);
});
