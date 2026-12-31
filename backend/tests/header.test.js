// featureos:global-header@1.0.0
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { beforeEach, test } from 'node:test';
import * as XLSX from 'xlsx';
import { api, capture, login, makeAdmin, makeCourse, makePartner, makeStudent, makeUser, models, sendWebhook, sign } from './helpers.js';

// Loaded after the helpers, which set the test environment first. A static import here would read backend/.env instead.
const { searchLimiter } = await import('../middleware/rateLimitMiddleware.js');
const { default: SearchDocument, SearchState } = await import('../models/SearchDocument.js');
const { default: UserNotification } = await import('../models/UserNotification.js');
const { notify } = await import('../services/notifyService.js');
const { backfillSearch, nightlyReconcile, reconcileSearch, syncSearch } = await import('../services/search/index.js');
const { normalize } = await import('../services/search/normalize.js');
const { User, Student, Partner, Course, Enrollment, Exam, ExamAttempt, Certificate, Payment, Pricing, Lead, ExcelUpload } = models;
beforeEach(async () => {
  await Promise.all([SearchDocument, SearchState, UserNotification, User, Student, Partner, Course, Enrollment, Exam, ExamAttempt, Certificate, Payment, Pricing, Lead, ExcelUpload].map((m) => m.deleteMany({})));
});
const freshLimit = async () => { for (const u of await User.find().select('_id')) searchLimiter.resetKey(String(u._id)); };
const find = async (as, query) => { await freshLimit(); const r = await as.get(`/api/search?${new URLSearchParams(query)}`); assert.equal(r.status, 200, r.body.message); return r.body.data; };
const palette = async (as, query) => { await freshLimit(); const r = await as.get(`/api/search/palette?${new URLSearchParams(query)}`); assert.equal(r.status, 200, r.body.message); return r.body.data; };
const lead = (name, extra = {}) => Lead.create({ name, email: `${crypto.randomUUID()}@example.test`, source: 'Contact form', enquiryType: 'contact', ...extra });
const titles = (r) => r.items.map((i) => i.title);
const count = (facet, value) => facet.find((f) => f.value === value)?.count;
const until = async (check) => { for (let i = 0; i < 100; i += 1) { if (await check()) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail('Timed out'); };
const inbox = async (as, query = '') => (await as.get(`/api/notifications${query}`)).body.data;
const kinds = async (as) => (await inbox(as)).items.map((n) => n.kind).sort();
const textOf = (n) => n.parts.map((p) => p.text).join('');
const newStudent = async (as, body) => (await as.post('/api/admin/students').send(body)).body.data;
const cert = (student, course, partner, extra = {}) => Certificate.create({
  certificateId: `CERT-2026-${Math.random().toString(36).slice(2, 10).toUpperCase()}`, student: student._id, course: course._id, enrollment: course._id, partner: partner?._id ?? null, type: 'completion',
  studentName: student.name, courseName: course.title, organizationName: 'Org', issueDate: new Date(), source: 'manual', ...extra,
});
const payment = (partner, orderRef, extra = {}) => Payment.create({ orderRef, purpose: 'student_upload', partner: partner._id, pricingSnapshot: { total: 100 }, amount: 100, status: 'pending', ...extra });
const book = (rows) => { const b = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(b, XLSX.utils.aoa_to_sheet([['Student Name', 'Email', 'Phone', 'Course', 'Certificate Type'], ...rows]), 'S'); return XLSX.write(b, { type: 'buffer', bookType: 'xlsx' }); };

test('sign-in is required everywhere, and unknown addresses still answer 404', async () => {
  for (const url of ['/me', '/search?q=a', '/search/palette?q=a', '/search/modules', '/notifications', '/notifications/unread-count']) assert.equal((await api.get(`/api${url}`)).status, 401, url);
  assert.equal((await api.post('/api/notifications/read-all')).status, 401);
  assert.equal((await api.get('/api/nothing-here')).status, 404);
});

test('ranking is the fixed order, with ties broken by date', async () => {
  const admin = await makeAdmin();
  await Course.create({ title: 'Advanced welding', code: 'WELD', slug: 'w0' }); // exact reference
  await lead('Weld'); // exact title
  await lead('Welding Works'); // starts with
  await lead('Best weld shop', { createdAt: new Date() }); // title contains
  await lead('Zed', { organization: 'North weld centre' }); // subtitle contains
  await lead('Unrelated');
  await backfillSearch();
  const scores = (await find(admin, { q: 'weld' })).items.map((i) => [i.title, i.score]);
  assert.deepEqual(scores.map((s) => s[1]), [1000, 1000, 500, 200, 100]);
  assert.deepEqual(scores.slice(2).map((s) => s[0]), ['Welding Works', 'Best weld shop', 'Zed']);

  const words = await find(admin, { q: 'centre zed' });
  assert.deepEqual(words.items.map((i) => [i.title, i.score]), [['Zed', 80]]);
  assert.equal((await find(admin, { q: 'zed missing' })).total, 0);

  const old = await lead('Twin One'); const recent = await lead('Twin Two');
  await Lead.collection.updateOne({ _id: old._id }, { $set: { updatedAt: new Date('2026-01-01') } });
  await syncSearch('leads', [old._id, recent._id]);
  assert.deepEqual(titles(await find(admin, { q: 'twin' })), ['Twin Two', 'Twin One']);
  assert.deepEqual(titles(await find(admin, { q: 'twin', sort: 'oldest' })), ['Twin One', 'Twin Two']);
});

test('accents, case and spaces do not matter, and special characters are plain text', async () => {
  assert.equal(normalize('  JOSÉ   Fernández '), 'jose fernandez');
  assert.notEqual(normalize('कि'), normalize('क')); // Hindi vowel signs are kept
  const admin = await makeAdmin();
  await lead('José Fernández'); await lead('50% (off) $name .*');
  await backfillSearch();
  for (const q of ['jose', 'JOSÉ', ' fernandez  ', 'jose fernandez']) assert.deepEqual(titles(await find(admin, { q })), ['José Fernández'], q);
  for (const q of ['.*', '$name', '(off)', '50%']) assert.deepEqual(titles(await find(admin, { q })), ['50% (off) $name .*'], q);
});

test('permissions filter rows, totals and facets, and nothing hints at what is hidden', async () => {
  const root = await makeAdmin();
  await makeUser('admin', 'staff@example.test', { permissions: ['courses.view', 'leads.manage'] });
  await makeUser('admin', 'none@example.test', { permissions: ['settings.view'] });
  const { partner } = await makePartner('p@example.test', 'Orbit Academy');
  await payment(partner, 'ORD-ORBIT1', { status: 'refunded' });
  await makeCourse({ title: 'Orbit basics' }); await lead('Orbit lead');
  await backfillSearch();

  const all = await find(root, { q: 'orbit' });
  assert.equal(all.total, 4); assert.equal(all.limited, false);
  const staff = await login('staff@example.test');
  const some = await find(staff, { q: 'orbit' });
  assert.equal(some.total, 2); assert.equal(some.limited, true);
  assert.deepEqual(some.facets.module.map((f) => f.value).sort(), ['courses', 'leads']); // manage includes view
  assert.equal(count(some.facets.status, 'Refunded'), undefined);
  assert.ok(!JSON.stringify(some).includes('ORBIT1'));
  // Filters cannot be used to probe hidden rows, and a hidden value behaves like an unknown one.
  const probe = await find(staff, { q: 'orbit', status: 'Refunded', module: 'payments' });
  assert.deepEqual([probe.total, probe.facets.status], [2, some.facets.status]);
  // The answer is the same whether or not a hidden record matches, so guessing letter by letter teaches nothing.
  assert.deepEqual(await find(staff, { q: 'ORD-ORBIT1' }), await find(staff, { q: 'ORD-ORBIT2' }));
  const p = await palette(staff, { q: 'orbit' });
  assert.equal(p.total, 2); assert.ok(p.groups.every((g) => ['courses', 'leads'].includes(g.module)));
  assert.deepEqual(await palette(staff, { q: 'orbit', module: 'payments' }), { groups: [], total: 0 });
  assert.deepEqual((await staff.get('/api/search/modules')).body.data.map((m) => m.module), ['courses', 'leads']);

  const nobody = await login('none@example.test');
  const nothing = await find(nobody, { q: 'orbit' });
  assert.deepEqual([nothing.items, nothing.total, nothing.limited], [[], 0, true]);
});

test('partners and students only ever reach their own records, and are never told about others', async () => {
  const admin = await makeAdmin();
  const a = await makePartner('a@example.test', 'Alpha'); const b = await makePartner('b@example.test', 'Beta');
  const s1 = await makeStudent('one@example.test', 'Kiran Shared'); const s2 = await makeStudent('two@example.test', 'Kiran Beta');
  const [open, draft] = [await makeCourse({ title: 'Kiran open course' }), await makeCourse({ title: 'Kiran draft course', isPublished: false })];
  const enroll = (student, course, partner) => Enrollment.create({ student: student._id, course: course._id, partner: partner._id, source: 'partner', status: 'active' });
  const e1 = await enroll(s1.student, open, a.partner); await enroll(s2.student, draft, b.partner);
  const c1 = await cert(s1.student, open, a.partner); await cert(s2.student, draft, b.partner);
  await cert(s1.student, open, a.partner, { status: 'revoked', isCurrent: false });
  await payment(a.partner, 'KIRAN-A'); await payment(b.partner, 'KIRAN-B');
  const exam = await Exam.create({ course: open._id, title: 'Kiran exam', passingPercent: 50, questionCount: 1, durationMinutes: 5, maxAttempts: 1, isPublished: true });
  await Exam.create({ course: open._id, title: 'Kiran hidden exam', passingPercent: 50, questionCount: 1, durationMinutes: 5, maxAttempts: 1 });
  await ExamAttempt.create({ exam: exam._id, student: s2.student._id, enrollment: e1._id, attemptNumber: 1, passingPercent: 50, startedAt: new Date(), expiresAt: new Date(), status: 'submitted', percentage: 90, passed: true });
  await lead('Kiran lead');
  await backfillSearch();
  assert.ok((await find(admin, { q: 'kiran' })).total >= 11);

  const mine = await find(a.as, { q: 'kiran' });
  assert.deepEqual(mine.items.map((i) => i.module).sort(), ['certificates', 'certificates', 'payments', 'students']);
  assert.equal(mine.limited, false); assert.equal(mine.total, 4);
  assert.ok(!/beta|KIRAN-B|two@/i.test(JSON.stringify(mine)));
  assert.equal(count(mine.facets.module, 'students'), 1);
  assert.ok(mine.items.every((i) => i.href.startsWith('/partner/')));
  assert.equal(mine.items.find((i) => i.module === 'students').status, ''); // account state is for staff
  assert.deepEqual((await find(a.as, { q: 'kiran beta' })).total, 0);
  assert.equal((await find(a.as, { q: 'two@example.test' })).total, 0);

  const own = await find(s1.as, { q: 'kiran' });
  assert.deepEqual(own.items.map((i) => `${i.module}:${i.type}`).sort(), ['certificates:Completion certificate', 'courses:Course', 'exams:Exam']);
  assert.equal(own.limited, false);
  assert.equal(own.items.find((i) => i.module === 'courses').href, `/student/courses/${e1._id}`);
  assert.equal(own.items.find((i) => i.module === 'certificates').id, c1.certificateId);
  assert.ok(own.items.every((i) => i.href.startsWith('/student/')));
  assert.deepEqual((await find(s2.as, { q: 'kiran exam' })).items.map((i) => i.type), ['Exam result']);
});

test('facets count the whole result, leave out their own selection and lead to exactly that many rows', async () => {
  const admin = await makeAdmin();
  for (let i = 0; i < 11; i += 1) await lead(`Facet ${i}`, { status: i % 2 ? 'new' : 'closed' });
  await makeCourse({ title: 'Facet course' }); await makeCourse({ title: 'Facet draft', isPublished: false });
  await backfillSearch();
  const all = await find(admin, { q: 'facet' });
  assert.deepEqual([all.total, all.items.length, all.pageSize], [13, 8, 8]);
  assert.equal((await find(admin, { q: 'facet', page: 2 })).items.length, 5);
  assert.equal(count(all.facets.module, 'leads'), 11);
  const ticked = await find(admin, { q: 'facet', module: 'leads' });
  assert.equal(ticked.total, 11);
  assert.equal(count(ticked.facets.module, 'courses'), 2); // own selection excluded
  assert.equal(count(ticked.facets.status, 'Published'), undefined); // others applied
  for (const name of ['module', 'type', 'status']) for (const { value, count: n } of all.facets[name]) assert.equal((await find(admin, { q: 'facet', [name]: value })).total, n, `${name}=${value}`);
  await freshLimit();
  const two = (await admin.get('/api/search?q=facet&status=New&status=Published')).body.data;
  assert.equal(two.total, 6);
  const kept = await find(admin, { q: 'facet', module: 'courses', status: 'New' });
  assert.equal(kept.total, 0); assert.equal(count(kept.facets.status, 'New'), 0); // a ticked value never vanishes
  assert.equal((await find(admin, { q: 'facet', module: 'old-module', type: 'Gone', status: 'Gone' })).total, 13);

  const p = await palette(admin, { q: 'facet', perGroup: 2 });
  assert.deepEqual(p.groups.map((g) => [g.module, g.total, g.items.length]).sort(), [['courses', 2, 2], ['leads', 11, 2]]);
  assert.equal(p.total, 13);
});

test('date filters and invalid parameters', async () => {
  const admin = await makeAdmin();
  const old = await lead('Dated old'); await lead('Dated new');
  await Lead.collection.updateOne({ _id: old._id }, { $set: { updatedAt: new Date('2026-03-10T20:00:00Z') } }); // 11 March in India
  await backfillSearch();
  assert.deepEqual(titles(await find(admin, { q: 'dated', date: '7' })), ['Dated new']);
  assert.deepEqual(titles(await find(admin, { q: 'dated', date: 'custom', from: '2026-03-11', to: '2026-03-11' })), ['Dated old']);
  assert.equal((await find(admin, { q: 'dated', date: '12', from: 'rubbish' })).total, 2);
  assert.equal((await find(admin, { q: '   ' })).total, 0);
  await freshLimit();
  const bad = ['date=custom', 'date=custom&from=2026-02-30&to=2026-03-01', 'date=custom&from=2026-03-02&to=2026-03-01', 'date=custom&from=2026-01-01&to=2999-01-01', 'sort=best', 'page=0', 'page=x', `q=${'a'.repeat(201)}`];
  for (const query of bad) assert.equal((await admin.get(`/api/search?${query.startsWith('q=') ? '' : 'q=dated&'}${query}`)).status, 422, query);
  for (const query of ['', 'q=%20', 'q=%CC%81', `q=${'a'.repeat(201)}`, 'q=a&perGroup=11']) assert.equal((await admin.get(`/api/search/palette?${query}`)).status, 422, query);
});

test('the 31st search in 10 seconds gets 429 with Retry-After, per person', async () => {
  const admin = await makeAdmin(); const other = await makeAdmin('other@example.test');
  await freshLimit();
  for (let i = 0; i < 30; i += 1) assert.equal((await admin.get('/api/search/palette?q=a')).status, 200);
  const blocked = await admin.get('/api/search?q=a');
  assert.equal(blocked.status, 429); assert.equal(blocked.body.code, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['retry-after']) >= 1 && Number(blocked.headers['retry-after']) <= 10);
  assert.equal((await other.get('/api/search?q=a')).status, 200);
  assert.equal((await admin.get('/api/notifications')).status, 200);
});

test('the index follows create, update, rename and delete', async () => {
  const admin = await makeAdmin();
  const student = await newStudent(admin, { name: 'Fresh Person', email: 'someone@example.test' });
  assert.deepEqual(titles(await find(admin, { q: 'someone@example.test' })), ['Fresh Person']);
  await admin.put(`/api/admin/students/${student._id}`).send({ name: 'Renamed Person' });
  assert.equal((await find(admin, { q: 'fresh person' })).total, 0);
  assert.deepEqual((await find(admin, { q: 'renamed' })).items.map((i) => i.href), [`/admin/students/${student._id}`]);
  await admin.delete(`/api/admin/students/${student._id}`);
  assert.equal((await find(admin, { q: 'renamed' })).total, 0);

  assert.equal((await api.post('/api/leads').send({ name: 'Web Visitor', email: 'v@example.test', source: 'Contact form', enquiryType: 'contact' })).status, 201);
  const [found] = (await find(admin, { q: 'web visitor' })).items;
  const id = found.href.split('=')[1];
  await admin.put(`/api/admin/leads/${id}`).send({ status: 'converted' });
  assert.equal((await find(admin, { q: 'web visitor' })).items[0].status, 'Converted');
  await admin.delete(`/api/admin/leads/${id}`);
  assert.equal((await find(admin, { q: 'web visitor' })).total, 0);

  // Renaming a partner also renames it on its payments.
  const { partner } = await makePartner('org@example.test', 'Before Ltd');
  await payment(partner, 'ORD-RENAME'); await backfillSearch(); await syncSearch('partners', partner._id); await syncSearch('payments', await Payment.distinct('_id'));
  await admin.put(`/api/admin/partners/${partner._id}`).send({ organizationName: 'After Ltd' });
  assert.deepEqual((await find(admin, { q: 'after ltd' })).items.map((i) => i.module).sort(), ['partners', 'payments']);
  assert.equal((await find(admin, { q: 'before ltd' })).total, 0);
});

test('an older copy never overwrites a newer one, and a search failure never breaks a write', async () => {
  const l = await lead('Newer name'); await syncSearch('leads', l._id);
  await SearchDocument.updateOne({ recordId: l._id }, { date: new Date(Date.now() + 60_000), title: 'From the future' });
  await syncSearch('leads', l._id);
  assert.equal((await SearchDocument.findOne({ recordId: l._id })).title, 'From the future');
  assert.equal(await SearchDocument.countDocuments({ recordId: l._id }), 1);
  const admin = await makeAdmin();
  const { bulkWrite } = SearchDocument; const { error } = console;
  SearchDocument.bulkWrite = () => Promise.reject(new Error('index is down')); console.error = () => {};
  try { assert.equal((await admin.post('/api/admin/students').send({ name: 'Still Saved', email: 'still@example.test' })).status, 201); } finally { SearchDocument.bulkWrite = bulkWrite; console.error = error; }
});

test('backfill is idempotent and repeats for an empty module or a new version', async () => {
  await lead('Backfilled'); await makeCourse({ title: 'Backfilled' });
  assert.ok((await backfillSearch()).includes('leads'));
  const before = await SearchDocument.countDocuments();
  assert.deepEqual(await backfillSearch(), []);
  await SearchState.updateOne({ _id: 'leads' }, { version: 0 });
  assert.deepEqual(await backfillSearch(), ['leads']);
  assert.equal(await SearchDocument.countDocuments(), before);
  await SearchDocument.deleteMany({ source: 'courses' });
  assert.deepEqual(await backfillSearch(), ['courses']);
  assert.equal(await SearchDocument.countDocuments(), before);
});

test('the nightly check repairs missed writes once a day, after 02:00 in India', async () => {
  const gone = await lead('Ghost'); await lead('Kept');
  await backfillSearch();
  await Lead.deleteOne({ _id: gone._id });
  await lead('Missed');
  await reconcileSearch();
  assert.deepEqual((await SearchDocument.distinct('title', { source: 'leads' })).sort(), ['Kept', 'Missed']);

  assert.equal(await nightlyReconcile(new Date('2026-05-01T10:00:00Z')), false); // first start only notes the day
  assert.equal(await nightlyReconcile(new Date('2026-05-01T20:29:00Z')), false); // 01:59 on 2 May
  const runs = await Promise.all([nightlyReconcile(new Date('2026-05-01T20:31:00Z')), nightlyReconcile(new Date('2026-05-01T20:31:00Z'))]);
  assert.deepEqual(runs.sort(), [false, true]);
  assert.equal(await nightlyReconcile(new Date('2026-05-02T09:00:00Z')), false);
});

test('GET /me names the partner organization or the platform', async () => {
  const admin = await makeAdmin(); const { partner, as } = await makePartner('me@example.test', 'My Academy');
  const { data } = (await as.get('/api/me')).body;
  assert.deepEqual([data.email, data.role, data.avatarUrl, data.company, data.searchEnabled], ['me@example.test', 'partner', null, { id: String(partner._id), name: 'My Academy' }, true]);
  assert.equal((await admin.get('/api/me')).body.data.company.name, 'Certification Platform');
});

test('notifications: only your own, read once, cursor paging', async () => {
  const mine = await makeStudent('n1@example.test'); const other = await makeStudent('n2@example.test');
  for (let i = 0; i < 5; i += 1) await notify({ userId: mine.student.user, kind: 'test', parts: [{ text: `No ${i} <b>`, bold: true }, ' plain'], href: '/student/dashboard' });
  await UserNotification.updateMany({}, { createdAt: new Date('2026-01-01') }, { timestamps: false }); // identical times still page cleanly
  await notify({ userId: [mine.student.user, other.student.user], actorId: other.student.user, kind: 'test', parts: ['x'], href: '/x' });
  assert.equal((await other.as.get('/api/notifications/unread-count')).body.data.count, 0); // the actor is left out

  const seen = []; let cursor = '';
  do { const page = await inbox(mine.as, `?limit=2${cursor && `&cursor=${cursor}`}`); assert.equal(page.unread, 6); seen.push(...page.items.map((n) => n.id)); cursor = page.nextCursor; } while (cursor);
  assert.equal(seen.length, 6); assert.equal(new Set(seen).size, 6);
  assert.deepEqual((await inbox(mine.as)).items.at(-1).parts, [{ text: 'No 0 <b>', bold: true }, { text: ' plain', bold: false }]);

  assert.equal((await other.as.post(`/api/notifications/${seen[0]}/read`)).status, 404);
  assert.equal((await inbox(mine.as)).unread, 6);
  for (let i = 0; i < 2; i += 1) assert.equal((await mine.as.post(`/api/notifications/${seen[0]}/read`)).status, 204);
  assert.equal((await inbox(mine.as, '?filter=unread')).items.length, 5);
  assert.deepEqual((await other.as.post('/api/notifications/read-all')).body.data, { updated: 0 });
  assert.deepEqual((await mine.as.post('/api/notifications/read-all')).body.data, { updated: 5 });
  assert.equal((await mine.as.get('/api/notifications/unread-count')).body.data.count, 0);
  for (const bad of ['cursor=abc', 'limit=51', 'filter=x']) assert.equal((await mine.as.get(`/api/notifications?${bad}`)).status, 422, bad);
});

test('real events notify the right people and never the person who caused them', async () => {
  const root = await makeAdmin(); await makeUser('admin', 'helper@example.test', { name: 'Helper', permissions: ['leads.manage', 'partners.view'] });
  const helper = await login('helper@example.test');
  const organization = { organizationName: 'New Org', contactPerson: 'Nia Org', address: '1 Road', organizationType: 'College or university', phone: '9999999999', email: 'nia@example.test', password: 'Password123' };
  assert.equal((await api.post('/api/partners/register').field({ ...organization, country: 'IS' }).attach('registration', Buffer.from('%PDF-1.4'), 'r.pdf')).status, 201);
  assert.deepEqual(await kinds(root), ['partner_applied']); // not also told about the matching lead
  assert.deepEqual(await kinds(helper), ['lead_new']);
  const partner = await Partner.findOne({ email: 'nia@example.test' });
  await Pricing.create({ name: 'Fee', kind: 'certificate_fee', valueType: 'flat', value: 100, effectiveFrom: new Date(0) });
  await root.post(`/api/admin/partners/${partner._id}/status`).send({ status: 'active' });
  const as = await login('nia@example.test');
  assert.deepEqual(await kinds(as), ['partner_approved']);

  const [l] = await Lead.find(); const helperId = (await User.findOne({ email: 'helper@example.test' }))._id;
  await root.put(`/api/admin/leads/${l._id}`).send({ assignedTo: helperId });
  assert.deepEqual(await kinds(helper), ['lead_assigned', 'lead_new']);
  const own = await lead('Own lead'); await helper.put(`/api/admin/leads/${own._id}`).send({ assignedTo: helperId });
  assert.equal((await inbox(helper)).items.length, 2);

  await UserNotification.deleteMany({});
  const course = await makeCourse({ title: 'Event course' });
  const send = async (n) => {
    const { upload } = (await as.post('/api/partners/upload-excel').attach('file', book([[`Event Person ${n}`, `event${n}@example.test`, '', 'Event course', 'Attendance']]), `f${n}.xlsx`)).body.data;
    return { upload, pay: (await as.post(`/api/partners/uploads/${upload._id}/confirm`)).body.data };
  };
  const first = await send(1);
  assert.deepEqual(await kinds(root), ['upload_imported']); assert.deepEqual(await kinds(as), []);
  await until(async () => (await find(as, { q: 'event person 1' })).total === 1);
  assert.equal((await find(as, { q: 'f1.xlsx' })).items[0].status, 'Imported');
  await root.post(`/api/admin/payments/${first.pay._id}/offline`).send({ reference: 'UTR 1' });
  assert.deepEqual(await kinds(as), ['payment_successful']); assert.deepEqual(await kinds(root), ['upload_imported']);
  assert.equal((await find(as, { q: first.pay.orderRef })).items[0].status, 'Successful');
  await root.post(`/api/admin/payments/${first.pay._id}/refund`).send({ amount: first.pay.amount, reason: 'Test' });
  assert.deepEqual(await kinds(as), ['payment_refunded', 'payment_successful']);
  assert.equal((await find(as, { q: first.pay.orderRef })).items[0].status, 'Refunded');

  const second = await send(2);
  const { orderId } = (await as.post(`/api/partners/payments/${second.pay._id}/checkout`)).body.data;
  await sendWebhook('payment.failed', { payment: { entity: { order_id: orderId, error_description: 'Declined' } } });
  assert.ok((await kinds(as)).includes('payment_failed'));
  await UserNotification.deleteMany({});
  const p = capture(orderId);
  const verified = await as.post(`/api/partners/payments/${second.pay._id}/verify`).send({ razorpay_order_id: orderId, razorpay_payment_id: p.id, razorpay_signature: sign(`${orderId}|${p.id}`, 'rzp_secret') });
  assert.equal(verified.status, 200, verified.body.message);
  assert.deepEqual(await kinds(as), []); assert.deepEqual(await kinds(root), ['payment_successful']);

  const { student, as: learner } = await makeStudent('learner@example.test', 'Lena Learner');
  await root.post(`/api/admin/students/${student._id}/enrollments`).send({ courseId: course._id, certificateTypes: ['attendance'] });
  assert.deepEqual(await kinds(learner), ['enrollment_assigned']);
  const enrollment = await Enrollment.findOne({ student: student._id });
  await root.put(`/api/admin/enrollments/${enrollment._id}`).send({ sessionsAttended: 10 });
  assert.deepEqual(await kinds(learner), ['certificate_issued', 'enrollment_assigned']);
  const [c] = await Certificate.find({ student: student._id });
  assert.equal((await find(learner, { q: c.certificateId })).items[0].score, 1000);
  await root.post(`/api/certificates/${c._id}/revoke`).send({ reason: 'Mistake' });
  assert.deepEqual(await kinds(learner), ['certificate_issued', 'certificate_revoked', 'enrollment_assigned']);
  assert.ok((await inbox(learner)).items.every((n) => n.href.startsWith('/student/') && textOf(n)));
  assert.equal((await find(root, { q: c.certificateId })).items[0].status, 'Revoked');
});

test('exam results reach the student, and a cancelled import leaves the partner search', async () => {
  const root = await makeAdmin();
  const { student, as } = await makeStudent('exam@example.test', 'Exam Taker');
  const course = await makeCourse({ title: 'Exam course' });
  const exam = await Exam.create({ course: course._id, title: 'Final exam', passingPercent: 50, questionCount: 1, durationMinutes: 5, maxAttempts: 1, isPublished: true });
  await models.Question.create({ exam: exam._id, text: 'Q', options: ['a', 'b'], correctIndex: 0, marks: 1 });
  await Enrollment.create({ student: student._id, course: course._id, source: 'admin', status: 'active' });
  const attempt = (await as.post(`/api/students/exams/${exam._id}/start`)).body.data;
  await as.post(`/api/students/attempts/${attempt._id}/submit`);
  const [n] = (await inbox(as)).items;
  assert.equal(textOf(n), 'You did not pass Final exam with 0%');
  assert.deepEqual((await find(as, { q: 'final exam' })).items.map((i) => [i.type, i.status]), [['Exam result', 'Not passed']]);

  await Pricing.create({ name: 'Fee', kind: 'certificate_fee', valueType: 'flat', value: 100, effectiveFrom: new Date(0) });
  const a = await makePartner('cancel@example.test', 'Cancel Org');
  await syncSearch('students', student._id);
  const { upload } = (await a.as.post('/api/partners/upload-excel').attach('file', book([['Typed name', 'exam@example.test', '', 'Other course', 'Attendance'], ['Only Mine', 'mine@example.test', '', 'Other course', 'Attendance']]), 'c.xlsx')).body.data;
  assert.equal(upload.validRows, 0);
  await makeCourse({ title: 'Other course' });
  const pay = (await a.as.post(`/api/partners/uploads/${upload._id}/confirm`)).body.data;
  await until(async () => (await find(a.as, { q: 'exam@example.test' })).total === 1 && (await find(a.as, { q: 'mine@example.test' })).total === 1);
  await a.as.post(`/api/partners/payments/${pay._id}/cancel`);
  assert.equal((await find(a.as, { q: 'exam@example.test' })).total, 0);
  assert.equal((await find(root, { q: 'mine@example.test' })).total, 0); // the import created it, so it is gone
  assert.equal((await find(root, { q: 'exam@example.test' })).total, 1);
});

test('GLOBAL_SEARCH is on unless it is "false"', () => {
  const read = (value) => execFileSync(process.execPath, ['--input-type=module', '-e', "import e from './config/env.js'; console.log('is', e.GLOBAL_SEARCH)"], { env: { ...process.env, GLOBAL_SEARCH: value }, encoding: 'utf8' }).includes('is true');
  assert.equal(read(''), true); assert.equal(read('true'), true); assert.equal(read('false'), false);
});
