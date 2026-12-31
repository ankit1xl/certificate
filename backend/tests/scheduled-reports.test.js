/* featureos:scheduled-reports-module@1.0.8 */
import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { api, login, makeAdmin, makeCourse, makePartner, makeUser, models } from './helpers.js';

const load = async (p) => import(`../${p}.js`);
const { default: LoginHistory } = await load('models/LoginHistory');
const { default: ReportAddress } = await load('models/ReportAddress');
const { default: ReportQuota } = await load('models/ReportQuota');
const { default: ReportSend } = await load('models/ReportSend');
const { default: ScheduledReport } = await load('models/ScheduledReport');
const { useTransport } = await load('services/emailService');
const { readFile } = await load('services/storageService');
const { rateVerdict, shareVerdict } = await load('services/scheduledReports/board');
const { buildModel } = await load('services/scheduledReports/model');
const { runReport, sweep } = await load('services/scheduledReports/send');
const { buildSubject, followCadence, lastSlot, nextRuns, periodFor, shortMonthNote } = await load('services/scheduledReports/schedule');
const { C } = await load('services/scheduledReports/charts');
const { askWaiting, CAPS } = await load('services/scheduledReports/consent');
const { cleanFiles } = await load('services/scheduledReports/links');
const { mailProblem, plainReason } = await load('services/scheduledReports/words');
const { buildWorkbook, sheetName, viewFile } = await load('services/scheduledReports/workbook');

const URL_ = '/api/scheduled-reports'; const DAY = 86_400_000; const TZ = 'Asia/Kolkata';
const ago = (d) => new Date(Date.now() - d * DAY);
const base = (extra = {}) => ({
  name: 'Weekly learning report', about: { mode: 'all', partners: [], people: [] }, sections: ['students', 'enrollments', 'certificates'], loginHistory: null, recipients: ['reader@example.test'],
  schedule: { every: 'weekly', days: [1], dayOfMonth: 1, time: '09:00', timezone: TZ }, subject: '', note: '', formats: { pdf: true, xlsx: true }, skipWhenEmpty: false, ...extra,
});
/** A mail server that only remembers. Nothing leaves this machine. */
function fakeMail(refuse = () => null) { const sent = []; useTransport({ sendMail: async (m) => { const why = refuse(m); if (why) throw new Error(why); sent.push(m); return { rejected: [] }; } }); return sent; }
async function enrol(partner, course, name, { days = 3, done = true, login: signedIn = true } = {}) {
  const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.test`; const at = ago(days);
  const user = await models.User.create({ name, email, role: 'student', passwordHash: 'x' });
  const [student] = await models.Student.insertMany([{ user: user._id, name, email, source: 'partner', createdAt: at, updatedAt: at }], { timestamps: false });
  const [row] = await models.Enrollment.insertMany([{ student: student._id, course: course._id, partner: partner?._id ?? null, source: 'partner', status: done ? 'completed' : 'active', progressPercent: done ? 100 : 0, completedAt: done ? at : undefined, entitlements: [{ certificateType: 'completion', status: 'active', activatedAt: at }], createdAt: at, updatedAt: at }], { timestamps: false });
  if (signedIn) await LoginHistory.create({ user: user._id, email, success: true, ip: '203.0.113.9', userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120', createdAt: at });
  return { user, student, enrollment: row };
}
const tokenOf = (mail) => /\/r\/([\w-]+)"/.exec(mail.html)[1];
let root; let A; let B; let course; let pa; let pb;
test.before(async () => {
  root = await makeAdmin();
  A = await makePartner('a@example.test', 'Alpha Academy'); B = await makePartner('b@example.test', 'Beta Bureau'); course = await makeCourse({ title: 'Workplace Safety' });
  pa = await enrol(A.partner, course, 'Asha Alpha'); pb = await enrol(B.partner, course, 'Bhavin Beta', { days: 40, done: false });
});
test.afterEach(async () => { useTransport(null); await Promise.all([ScheduledReport, ReportAddress, ReportQuota].map((m) => m.deleteMany({}))); });

test('schedule maths: month ends, last day, time zones and clock changes', () => {
  const s = (o) => ({ every: 'monthly', days: [], dayOfMonth: 31, time: '09:00', timezone: TZ, ...o });
  assert.deepEqual(nextRuns(s(), new Date('2027-01-31T04:00:00Z')).map((d) => d.toISOString()), ['2027-02-28T03:30:00.000Z', '2027-03-31T03:30:00.000Z', '2027-04-30T03:30:00.000Z']);
  assert.equal(nextRuns(s({ dayOfMonth: 'last' }), new Date('2028-02-01T00:00:00Z'), 1)[0].toISOString(), '2028-02-29T03:30:00.000Z');
  assert.match(shortMonthNote(s()), /last day/); assert.equal(shortMonthNote(s({ dayOfMonth: 5 })), null);
  assert.equal(nextRuns(s({ every: 'weekly', days: [1], timezone: 'America/New_York', time: '00:30' }), new Date('2026-06-01T00:00:00Z'), 1)[0].toISOString(), '2026-06-01T04:30:00.000Z');
  assert.equal(nextRuns(s({ every: 'daily', days: [0, 1, 2, 3, 4, 5, 6], timezone: 'America/New_York', time: '02:30' }), new Date('2027-03-14T05:00:00Z'), 1)[0].toISOString(), '2027-03-14T07:30:00.000Z');
  assert.equal(lastSlot(s({ every: 'weekly', days: [1] }), new Date('2026-10-14T00:00:00Z')).toISOString(), '2026-10-12T03:30:00.000Z');
  const p = periodFor(s({ every: 'weekly', days: [1] }), new Date('2026-10-12T03:30:00Z'));
  assert.equal(p.label, '5–11 Oct 2026'); assert.equal(p.from.toISOString(), '2026-10-04T18:30:00.000Z'); assert.equal(p.to.toISOString(), '2026-10-11T18:30:00.000Z');
  assert.equal(periodFor(s(), new Date('2027-01-31T03:30:00Z')).label, 'December 2026');
});
test('the subject carries the dates and time, follows the cadence and names one partner once', () => {
  const make = (every, o = {}) => { const at = new Date('2026-10-12T05:00:00Z'); return buildSubject({ subject: '', name: 'Sales report', period: periodFor({ every, days: [1], timezone: TZ }, at), madeAt: at, timezone: TZ, ...o }).subject; };
  assert.equal(make('daily'), 'Sales report – 12 Oct 2026 – 10:30 AM'); assert.equal(make('weekly'), 'Sales report – 5–11 Oct 2026 – 10:30 AM'); assert.equal(make('monthly', { test: true }), '[Test] Sales report – September 2026 – 10:30 AM');
  assert.match(make('weekly', { only: 'Acme' }), /^Acme · Sales report/); assert.doesNotMatch(make('weekly', { only: 'Acme', name: 'Acme sales' }), /·/);
  assert.equal(followCadence('Daily DAILY daily sales', 'weekly'), 'Weekly WEEKLY weekly sales');
});
test('verdicts change exactly at their limits', () => {
  assert.deepEqual([0.88, 0.87, 0.78, 0.77, null].map(rateVerdict), ['ok', 'watch', 'watch', 'bad', 'none']);
  assert.deepEqual([[0, 10], [1, 10], [1, 11], [0, 0]].map(([n, a]) => shareVerdict(n, a)), ['ok', 'bad', 'watch', 'none']);
});
test('sheet names are legal, short and never twice', () => {
  const used = new Set(); const names = ['A/B:C*?[x]', 'x'.repeat(50), 'x'.repeat(50), '', 'Summary', 'summary'].map((n) => sheetName(n, used));
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 6); for (const n of names) assert.ok(n && n.length <= 31 && !/[:\\/?*[\]]/.test(n), n);
});

test('each role is offered its own parts, and the server refuses the rest', async () => {
  await makeUser('admin', 'few@example.test', { permissions: ['reports.manage', 'students.view'] }); await makeUser('admin', 'none@example.test', { permissions: ['students.view'] });
  const few = await login('few@example.test'); const none = await login('none@example.test');
  const keys = async (as) => { const o = (await as.get(`${URL_}/options`)).body.data; return { o, keys: o.groups.flatMap((g) => g.sections.map((s) => s.key)) }; };
  const r = await keys(root); const f = await keys(few); const p = await keys(A.as);
  for (const k of ['payments', 'partners', 'leads', 'sign-ins', 'by-partner', 'by-person']) assert.ok(r.keys.includes(k), k);
  assert.deepEqual(f.keys, ['students', 'enrollments']); const money = f.o.groups.find((g) => g.key === 'money'); assert.ok(money.locked && money.lockReason);
  for (const k of ['partners', 'leads', 'by-partner']) assert.ok(!p.keys.includes(k), k); assert.equal(p.o.usesPartners, false);
  assert.equal(f.o.login.canUse, false); assert.equal(r.o.mail.configured, false); assert.deepEqual(f.o.mail.missing, []); assert.equal(r.o.startingPoints[0].key, 'custom');
  assert.equal((await none.get(`${URL_}/options`)).status, 403); assert.equal((await api.get(URL_)).status, 401);
  const refused = await few.post(URL_).send(base({ sections: ['payments'] })); assert.equal(refused.status, 422); assert.match(refused.body.details.sections, /Payments cannot be used/);
  assert.equal((await A.as.post(URL_).send(base({ sections: ['partners'] }))).status, 422);
  // The summary of a report shows more than its parts, so an admin with fewer rights cannot open or redirect it.
  const own = (await root.post(URL_).send(base({ sections: ['students'] }))).body.data; const seen = (await few.get(`${URL_}/${own._id}`)).body.data; assert.equal(seen.readOnly, true);
  assert.equal((await few.put(`${URL_}/${own._id}`).send(base({ sections: ['students'], recipients: ['few@example.test'] }))).status, 403); assert.equal((await few.post(`${URL_}/${own._id}/send-now`)).status, 403);
  const send = (await root.post(`${URL_}/${own._id}/send-now`)).body.data; assert.equal((await few.get(`${URL_}/sends/${send._id}/xlsx`)).status, 403); assert.equal((await few.get(`${URL_}/sends/${send._id}`)).body.data.summary, null);
});

test('every problem is named beside the field it is about', async () => {
  const problem = async (extra, key, words) => { const r = await root.post(URL_).send(base(extra)); assert.equal(r.status, 422, key); assert.match(r.body.details[key] ?? '', words, JSON.stringify(r.body.details)); };
  const chosen = { mode: 'chosen', partners: [String(A.partner._id)], people: [] };
  await problem({ name: ' ' }, 'name', /name/); await problem({ recipients: [] }, 'recipients', /at least one/); await problem({ recipients: ['nope'] }, 'recipients', /"nope" is not/); await problem({ sections: [] }, 'sections', /at least one part/);
  await problem({ schedule: { ...base().schedule, days: [] } }, 'schedule.days', /at least one day/); await problem({ schedule: { ...base().schedule, time: '25:00' } }, 'schedule.time', /time/); await problem({ formats: { pdf: false, xlsx: false } }, 'formats', /PDF, Excel/);
  await problem({ about: { ...chosen, partners: [] } }, 'about.partners', /at least one partner/); await problem({ about: { ...chosen, people: [String(pb.student._id)] } }, 'about.people', /does not belong/);
  await problem({ about: chosen, sections: ['partners'] }, 'sections', /covers all partners/); await problem({ sections: ['students', 'by-person'] }, 'sections', /chosen partners/);
  await problem({ about: chosen, sections: ['by-person'] }, 'formats', /PDF needs at least one part/); await problem({ about: chosen, sections: ['students', 'by-person'], formats: { pdf: true, xlsx: false } }, 'formats', /Tick Excel/);
  await problem({ about: chosen, loginHistory: { dates: 'custom', from: '2026-05-02', to: '2026-05-01' } }, 'loginHistory.from', /after the end/);
  assert.equal((await root.post(URL_).send(base())).status, 201); await problem({ name: 'weekly LEARNING report' }, 'name', /already has this name/);
});

test('previews use the real builders before anything is saved', async () => {
  const report = base({ note: '<script>alert(1)</script>', name: 'Weekly <b>report</b>', sections: ['students', 'enrollments', 'exams', 'certificates', 'payments', 'leads'] });
  const see = async (kind) => { const r = await root.post(`${URL_}/preview`).send({ report, kind }); assert.equal(r.status, 200, r.body.message); return r.body.data; };
  const mail = await see('email'); assert.doesNotMatch(mail.html, /<script>|<b>report/); assert.match(mail.html, /&lt;script&gt;/); assert.match(mail.subject, /report<\/b> – .+ – \d+:\d\d [AP]M$/);
  const order = ['Hi there', 'From Test User', 'Learning', 'Covers', 'Period', 'Attached', 'Open this report', 'Opens without signing in.', 'Stop these emails', 'All rights reserved']; let at = -1;
  for (const word of order) { const i = mail.html.indexOf(word, at + 1); assert.ok(i > at, word); at = i; }
  for (const word of ['LEARNING', 'COVERS:', 'PERIOD:', 'How it is worked out', 'Stop these emails:']) assert.ok(mail.text.includes(word), word);
  assert.doesNotMatch(mail.html, /NaN|undefined|null%/);
  const pdf = await see('pdf'); const bytes = Buffer.from(pdf.base64, 'base64'); assert.equal(bytes.subarray(0, 5).toString(), '%PDF-'); assert.ok(bytes.subarray(-32).toString().includes('%%EOF')); assert.equal((bytes.toString('latin1').match(/\/Type \/Page\n/g) ?? []).length, pdf.pages);
  const book = await see('xlsx'); assert.deepEqual(book.sheets.map((s) => s.name), ['Summary', 'New students', 'Enrollments', 'Exam results', 'Certificates issued', 'Payments', 'New leads']); assert.equal(book.images.length, 12);
  assert.equal(await ScheduledReport.countDocuments(), 0); assert.equal(await ReportSend.countDocuments({ reportName: report.name }), 0);
  const plan = (await root.post(`${URL_}/schedule`).send({ schedule: report.schedule, name: 'Weekly', subject: '' })).body.data; assert.equal(plan.nextRuns.length, 3); assert.match(plan.subject, /^Weekly – /);
});

test('the workbook opens on the board and holds real numbers and dates', async () => {
  const caller = { user: await models.User.findOne({ role: 'super_admin' }) }; const report = { ...base({ sections: ['students', 'enrollments', 'payments', 'certificates'] }) };
  const model = await buildModel(report, caller); const buffer = await buildWorkbook(model); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer); const ws = wb.getWorksheet('Summary');
  assert.equal(ws.properties.tabColor.argb.length, 8); assert.equal(ws.views[0].ySplit, 2); assert.equal(ws.views[0].showGridLines, false); assert.equal(ws.pageSetup.fitToWidth, 1);
  assert.deepEqual([1, 2, 3, 8, 9, 16].map((c) => ws.getColumn(c).width), [46, 26, 18.43, 18.43, 16, 16]);
  assert.equal(ws.getCell('A1').value, `${model.workspace} — ${report.name}`); assert.match(String(ws.getCell('G1').value), /^Oversight: /); assert.deepEqual(ws.getImages().map((i) => i.range.tl.nativeRow), [...Array(6).fill(3), ...Array(3).fill(10), ...Array(3).fill(26)]);
  const titles = []; ws.eachRow((row) => { const c = row.getCell(1); if (c.font?.size === 14) titles.push(c.value); });
  assert.deepEqual(titles, ['At a glance: how each number is worked out', 'Key points', 'Chase first', 'Oversight', 'Courses', 'Status now by certificate type', `In this period: ${model.period.label}`, 'By partner', 'About this report', 'Notes']);
  ws.eachRow((row) => row.eachCell((c) => assert.doesNotMatch(String(c.value), /NaN|undefined|Infinity/)));
  const sheet = wb.getWorksheet('New students'); const header = Number(/A(\d+)/.exec(sheet.autoFilter.from ? `A${sheet.autoFilter.from.row}` : sheet.autoFilter)[1]); assert.ok(sheet.getCell(header, 1).note); assert.ok(sheet.getCell(header + 1, 2).value instanceof Date);
  for (const s of model.sections) for (const f of s.formulas) { assert.match(f, /^[^=]+ = .*[a-z)] ?.*\(.+\).* = .+$/, f); assert.doesNotMatch(f, /= [\d₹]+ [÷+−]/, f); }
  assert.ok(!JSON.stringify(model.board).includes('203.0.113.9'));
  // A picture that cannot be drawn leaves its figures as cells.
  const plain = new ExcelJS.Workbook(); await plain.xlsx.load(await buildWorkbook(model, { draw: async () => null })); assert.equal(plain.getWorksheet('Summary').getImages().length, 0); assert.equal(plain.getWorksheet('Summary').getCell('A4').value, 'Courses completed');
});

test('a partner only ever sees their own students, reports, emails and files', async () => {
  const text = async (as, extra) => { const r = await as.post(`${URL_}/preview`).send({ report: base({ sections: ['students', 'enrollments', 'certificates'], ...extra }), kind: 'xlsx' }); assert.equal(r.status, 200, r.body.message); return JSON.stringify(r.body.data.sheets); };
  const mine = await text(A.as); assert.ok(mine.includes('Asha Alpha')); assert.ok(!mine.includes('Bhavin') && !mine.includes('Beta Bureau'));
  // Naming another partner or their student in the request changes nothing.
  const forged = await text(A.as, { about: { mode: 'chosen', partners: [String(B.partner._id)], people: [String(pb.student._id)] }, sections: ['students', 'by-person'], loginHistory: { dates: 'last30', results: 'both' } }); assert.ok(!forged.includes('Bhavin') && !forged.includes('Beta Bureau'));
  assert.equal((await A.as.post(URL_).send(base({ about: { mode: 'chosen', partners: [], people: [String(pb.student._id)] } }))).status, 422);
  assert.ok((await A.as.get(`${URL_}/people?partner=${B.partner._id}`)).body.data.every((p) => p.name !== 'Bhavin Beta')); assert.equal((await A.as.get(`${URL_}/partners`)).status, 403);
  const saved = (await A.as.post(URL_).send(base({ recipients: ['a@example.test'] }))).body.data; const send = (await A.as.post(`${URL_}/${saved._id}/send-now`)).body.data;
  for (const path of [saved._id, `sends/${send._id}`, `sends/${send._id}/pdf`]) assert.equal((await B.as.get(`${URL_}/${path}`)).status, 404, path);
  assert.equal((await B.as.get(URL_)).body.meta.total, 0); assert.equal((await B.as.get(`${URL_}/sends`)).body.meta.total, 0); assert.equal((await B.as.delete(`${URL_}/${saved._id}`)).status, 404);
  const file = await A.as.get(`${URL_}/sends/${send._id}/xlsx`).buffer(true).parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); }); const stored = JSON.stringify((await viewFile(file.body)).sheets); assert.ok(stored.includes('Asha Alpha') && !stored.includes('Beta'));
  assert.equal((await root.get(`${URL_}/${saved._id}`)).body.data.readOnly, true);
});

test('without a mail server a send is recorded as not configured, with its files kept', async () => {
  const saved = (await root.post(URL_).send(base())).body.data; const send = (await root.post(`${URL_}/${saved._id}/send-now`)).body.data;
  assert.equal(send.status, 'not_configured'); assert.equal(send.counts.sent, 0); assert.equal(send.recipients[0].status, 'not_configured'); assert.ok(send.files.pdf.size > 1000 && send.files.xlsx.size > 1000);
  const t = await root.post(`${URL_}/test`).send({ report: base() }); assert.equal(t.body.data.status, 'not_configured');
  const row = (await root.get(`${URL_}/${saved._id}`)).body.data; assert.equal(row.state, 'on'); assert.equal(row.lastSend.status, 'not_configured');
  // Nobody received that email, so the token stored for it opens nothing.
  assert.equal((await api.get(`/api/report-links/${'x'.repeat(43)}`)).status, 404);
});

test('two sweeps at once send one email, marked late after downtime, and the next time moves on', async () => {
  const sent = fakeMail(); const saved = (await root.post(URL_).send(base({ recipients: ['one@example.test', 'two@example.test'] }))).body.data;
  await ScheduledReport.updateOne({ _id: saved._id }, { nextRunAt: ago(21) }); await Promise.all([sweep(), sweep(), sweep()]);
  const sends = await ReportSend.find({ report: saved._id }).lean(); assert.equal(sends.length, 1); assert.equal(sends[0].status, 'sent'); assert.equal(sends[0].late, true); assert.deepEqual(sent.map((m) => m.to).sort(), ['one@example.test', 'two@example.test']);
  assert.ok(sent.every((m) => m.attachments.length === 2 && m.headers['List-Unsubscribe'] && m.text)); assert.notEqual(tokenOf(sent[0]), tokenOf(sent[1])); assert.ok(!JSON.stringify(sends).includes(tokenOf(sent[0])));
  const after = await ScheduledReport.findById(saved._id).lean(); assert.ok(after.nextRunAt > new Date());
  // The same period again is refused by the unique index even if the time were set back.
  await ScheduledReport.updateOne({ _id: saved._id }, { nextRunAt: ago(1) }); await sweep(); assert.equal(sent.length, 2); assert.ok((await ScheduledReport.findById(saved._id).lean()).nextRunAt > new Date());
});
test('a crash is finished without mailing anybody twice', async () => {
  const sent = fakeMail(); const saved = (await root.post(URL_).send(base({ recipients: ['a@x.test', 'b@x.test', 'c@x.test'] }))).body.data; const report = await ScheduledReport.findById(saved._id).lean();
  const send = await runReport(report, { kind: 'manual' }); sent.length = 0;
  await ReportSend.updateOne({ _id: send._id }, { $set: { status: 'sending', leaseUntil: ago(1), 'recipients.1.status': 'sending', 'recipients.2.status': 'pending' } }); await Promise.all([sweep(), sweep()]);
  const done = await ReportSend.findById(send._id).lean(); assert.deepEqual(done.recipients.map((r) => r.status), ['sent', 'failed', 'sent']); assert.equal(done.status, 'partial'); assert.deepEqual(sent.map((m) => m.to), ['c@x.test']);
});
test('failures are recorded in plain words, with the mail server\'s own for staff, and the report stays on', async () => {
  fakeMail((m) => (m.to === 'bad@example.test' ? '550 mailbox unavailable' : null)); const saved = (await root.post(URL_).send(base({ recipients: ['bad@example.test', 'good@example.test'] }))).body.data;
  await ScheduledReport.updateOne({ _id: saved._id }, { nextRunAt: ago(1) }); await sweep();
  const row = (await root.get(`${URL_}/sends?report=${saved._id}`)).body.data[0]; assert.equal(row.status, 'partial'); assert.equal(row.recipients[0].problem, 'The mail server refused this address.'); assert.match(row.recipients[0].error, /550 mailbox/); assert.equal(row.reason, 'The mail server refused an address.'); assert.deepEqual(row.counts, { sent: 1, failed: 1, skipped: 0, waiting: 0 });
  assert.equal((await root.get(`${URL_}/${saved._id}`)).body.data.state, 'on'); assert.equal((await root.get(`${URL_}/sends?status=sent&report=${saved._id}`)).body.meta.total, 0);
});
test('an empty period is skipped only when asked, and says why', async () => {
  const sent = fakeMail(); const quiet = { sections: ['leads'], skipWhenEmpty: true }; const saved = (await root.post(URL_).send(base(quiet))).body.data;
  const skipped = (await root.post(`${URL_}/${saved._id}/send-now`)).body.data; assert.equal(skipped.status, 'skipped'); assert.match(skipped.reason, /Nothing happened/); assert.equal(sent.length, 0);
  await root.put(`${URL_}/${saved._id}`).send(base({ ...quiet, skipWhenEmpty: false })); assert.equal((await root.post(`${URL_}/${saved._id}/send-now`)).body.data.status, 'sent'); assert.match(sent[0].html, /No leads have ever been recorded/);
});

test('a link opens one email without sign-in, expires, and stops only on POST', async () => {
  const sent = fakeMail(); const saved = (await root.post(URL_).send(base({ note: 'Read this first', recipients: ['reader@example.test', 'other@example.test'] }))).body.data; const { _id } = (await root.post(`${URL_}/${saved._id}/send-now`)).body.data;
  const token = tokenOf(sent[0]); const url = `/api/report-links/${token}`; const page = await api.get(url); assert.equal(page.status, 200); const d = page.body.data;
  assert.equal(d.title, saved.name); assert.equal(d.sharedWith, 'reader@example.test'); assert.equal(d.note.text, 'Read this first'); assert.match(d.linkNote, /stops working on \d+ \w+ \d{4}/); assert.equal(d.sheets[0].name, 'Summary'); assert.equal(d.images.length, 12); assert.ok(d.about.length && d.summary.tiles.length); assert.match(page.headers['x-robots-tag'], /noindex/); assert.match(page.headers['cache-control'], /no-store/); assert.ok(!page.headers['set-cookie']); assert.ok(!page.text.includes('other@example.test'));
  assert.equal((await api.get(`${url}/pdf`)).headers['content-type'], 'application/pdf'); assert.equal((await api.get(`/api/report-links/${token.slice(0, -1)}`)).status, 404); assert.equal((await api.get(`${url}x`)).status, 404);
  // Frozen: what was sent stays, whatever changes afterwards.
  const figure = d.summary.tiles[0].figure; const extra = await enrol(null, course, 'Later Person'); assert.equal((await api.get(url)).body.data.summary.tiles[0].figure, figure); await models.Enrollment.deleteOne({ _id: extra.enrollment._id });
  assert.equal((await api.get(`${url}/stop`)).status, 422); assert.equal(await ReportAddress.countDocuments({ stoppedAt: { $ne: null } }), 0);
  await ReportSend.collection.updateOne({ _id: (await ReportSend.findById(_id))._id }, { $set: { createdAt: ago(31) } }); const old = await api.get(url); assert.equal(old.status, 410); assert.equal(old.body.details.state, 'expired'); assert.ok(!JSON.stringify(old.body).includes('Learning'));
  const stop = await api.post(`${url}/stop`).type('form').send('List-Unsubscribe=One-Click'); assert.equal(stop.status, 200); assert.equal(stop.body.data.already, false); assert.equal((await api.post(`${url}/stop`)).body.data.already, true); assert.equal((await api.get(url)).body.details.state, 'stopped'); assert.equal((await api.get(`${url}/pdf`)).status, 410);
  sent.length = 0; const next = (await root.post(`${URL_}/${saved._id}/send-now`)).body.data; assert.deepEqual(sent.map((m) => m.to), ['other@example.test']); assert.equal(next.counts.skipped, 1); assert.equal(next.status, 'sent');
});
test('a test goes only to the person who asked, and is not a run', async () => {
  const sent = fakeMail(); const before = await ReportSend.countDocuments(); const r = await root.post(`${URL_}/test`).send({ report: base() });
  assert.equal(r.body.data.status, 'sent'); assert.deepEqual(sent.map((m) => m.to), ['root@example.test']); assert.match(sent[0].subject, /^\[Test\] /); assert.match(sent[0].html, /TEST — ONLY YOU GOT THIS/); assert.doesNotMatch(sent[0].html, /\/r\//); assert.equal(await ReportSend.countDocuments(), before);
});

test('chosen partners: only their people count, login history lists them, and no IP address appears', async () => {
  const about = { mode: 'chosen', partners: [String(A.partner._id)], people: [] }; const report = base({ name: 'Partner report', about, sections: ['students', 'by-partner', 'by-person'], loginHistory: { dates: 'last30', results: 'success', extras: ['device'] } });
  const book = (await root.post(`${URL_}/preview`).send({ report, kind: 'xlsx' })).body.data; assert.deepEqual(book.sheets.map((s) => s.name), ['Summary', 'New students', 'By partner', 'By person', 'Login history']); const all = JSON.stringify(book); assert.ok(all.includes('Asha Alpha') && !all.includes('Bhavin') && !all.includes('203.0.113.9'));
  assert.ok(book.sheets.at(-1).hiddenRows.length >= 1); assert.equal(book.sheets[0].rows[0][6], undefined); assert.match(book.filename, /^alpha-academy-partner-report-/);
  const size = (await root.post(`${URL_}/login-size`).send({ report })).body.data; assert.equal(size.logins, 1); assert.equal(size.people, 1); assert.equal(size.capped, false);
  // Every chosen partner gone: the run is skipped and recorded, and the report stays on.
  const saved = (await root.post(URL_).send(report)).body.data; const gone = await models.Partner.findByIdAndDelete(A.partner._id).lean(); const r = (await root.post(`${URL_}/${saved._id}/send-now`)).body.data; assert.equal(r.status, 'skipped'); assert.match(r.reason, /gone/); await models.Partner.collection.insertOne(gone);
  assert.equal((await ScheduledReport.findById(saved._id)).state, 'on');
});
test('a deleted student keeps their name and every count', async () => {
  const see = async () => (await root.post(`${URL_}/preview`).send({ report: base(), kind: 'xlsx' })).body.data; const count = (b) => b.sheets[1].rows.flat().filter((c) => c?.v === 'Asha Alpha').length;
  const before = await see(); const figure = (b) => b.sheets[1].rows[1][0].w; await models.Student.updateOne({ _id: pa.student._id }, { deletedAt: new Date(), isActive: false }); const after = await see();
  assert.equal(figure(after), figure(before)); assert.ok(count(before) > 0); assert.equal(count(after), count(before)); await models.Student.updateOne({ _id: pa.student._id }, { deletedAt: null, isActive: true });
});
test('a report whose owner is gone stops with a reason, and turning it on takes it over', async () => {
  await makeUser('super_admin', 'leaving@example.test'); const leaving = await login('leaving@example.test'); const sent = fakeMail(); const saved = (await leaving.post(URL_).send(base())).body.data;
  const user = await models.User.findOneAndUpdate({ email: 'leaving@example.test' }, { isActive: false, deletedAt: new Date() }); await ScheduledReport.updateOne({ _id: saved._id }, { nextRunAt: ago(1) }); await sweep(); assert.equal(sent.length, 0);
  const row = (await root.get(`${URL_}/${saved._id}`)).body.data; assert.equal(row.state, 'off'); assert.equal(row.blockedReason, 'The person who set this report up no longer has an account, so it stopped.'); assert.equal(row.createdBy, null);
  const on = (await root.post(`${URL_}/${saved._id}/state`).send({ state: 'on' })).body.data; assert.equal(on.state, 'on'); assert.equal(on.blockedReason, null); assert.notEqual(String(on.createdBy._id), String(user._id));
});
test('history outlives the report, its links do not, and every change is in the audit log', async () => {
  const sent = fakeMail(); const saved = (await root.post(URL_).send(base())).body.data; await root.put(`${URL_}/${saved._id}`).send(base({ name: 'Renamed' })); await root.post(`${URL_}/${saved._id}/send-now`); await root.post(`${URL_}/${saved._id}/state`).send({ state: 'off' }); assert.equal((await root.delete(`${URL_}/${saved._id}`)).status, 200);
  assert.equal((await root.get(`${URL_}/${saved._id}`)).status, 404); const history = (await root.get(`${URL_}/sends?report=${saved._id}`)).body.data; assert.equal(history.length, 1); assert.equal(history[0].reportName, 'Renamed'); assert.equal((await api.get(`/api/report-links/${tokenOf(sent[0])}`)).status, 410);
  const actions = (await models.AuditLog.find({ entityId: String(saved._id) }).lean()).map((a) => a.action); for (const a of ['report.create', 'report.update', 'report.sent', 'report.turned_off', 'report.delete']) assert.ok(actions.includes(a), a);
});
test('a workspace with nothing in it still gives a whole report', async () => {
  const empty = await makePartner('empty@example.test', 'Empty Org');
  for (const kind of ['email', 'pdf', 'xlsx']) { const r = await empty.as.post(`${URL_}/preview`).send({ report: base({ sections: ['students', 'enrollments', 'exams', 'certificates', 'payments', 'payments-due'] }), kind }); assert.equal(r.status, 200, r.body.message); assert.doesNotMatch(JSON.stringify(kind === 'xlsx' ? r.body.data.sheets : r.body.data.html ?? ''), /NaN|Infinity|undefined/); }
});

test('coloured words are readable on every fill they sit on', () => {
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [text, fills] of [[C.redText, [C.redFill, C.card, '#FFFFFF']], [C.amberText, [C.amberFill, C.card, '#FFFFFF']], [C.greenText, [C.greenFill, C.card, '#FFFFFF']], [C.sub, [C.card, '#FFFFFF']]]) for (const f of fills) assert.ok(ratio(text, f) >= 4.5, `${text} on ${f}: ${ratio(text, f)}`);
});
test('a mail server\'s answer is put in plain words first', () => {
  const said = { 'Invalid login: 535 5.7.8 Error': /user name or password/, 'connect ECONNREFUSED 10.0.0.1:25': /could not be reached/, "Can't send mail - all recipients were rejected: 550 no such user": /refused this address/, 'Message failed: 552 size exceeded': /too big/, 'Message failed: 451 odd': /did not accept this email/ };
  for (const [raw, plain] of Object.entries(said)) assert.match(mailProblem(raw), plain, raw); assert.equal(mailProblem(undefined), null);
});
test('the Excel preview carries the file it shows', async () => {
  const about = { mode: 'chosen', partners: [String(A.partner._id)], people: [] }; const report = base({ about, sections: ['students', 'by-person'], loginHistory: { dates: 'last30', results: 'both' } });
  const d = (await root.post(`${URL_}/preview`).send({ report, kind: 'xlsx' })).body.data; const bytes = Buffer.from(d.base64, 'base64'); assert.equal(bytes.length, d.size); assert.match(d.filename, /\.xlsx$/);
  const file = await viewFile(bytes); assert.deepEqual(file.sheets.map((s) => [s.name, s.rows.length]), d.sheets.map((s) => [s.name, s.totalRows])); assert.equal(file.sheets[0].rows[0][0].w, d.sheets[0].rows[0][0].w); assert.equal(file.images.length, d.images.length);
});
test('a saved report is previewed with its owner\'s access, and only for those who may open it', async () => {
  const mine = (await A.as.post(URL_).send(base({ name: 'Alpha report' }))).body.data; const see = (as, body) => as.post(`${URL_}/preview`).send({ kind: 'xlsx', ...body }); const all = (r) => JSON.stringify(r.body.data.sheets);
  const admin = await see(root, { id: mine._id }); assert.equal(admin.status, 200, admin.body.message); assert.ok(all(admin).includes('Asha Alpha')); assert.ok(!all(admin).includes('Bhavin') && !all(admin).includes('Beta Bureau')); assert.equal((await root.get(`${URL_}/${mine._id}`)).body.data.canPreview, true);
  // Somebody else's id opens nothing, with or without a draft beside it, and no draft can ride on an id.
  const wide = base({ sections: ['students', 'payments'] }); assert.equal((await see(B.as, { id: mine._id })).status, 404); assert.equal((await see(B.as, { id: mine._id, report: wide })).status, 404);
  const platform = (await root.post(URL_).send(base({ name: 'Everything', sections: ['students', 'leads'] }))).body.data; assert.equal((await see(A.as, { id: platform._id })).status, 404); assert.equal((await see(A.as, { id: platform._id, report: wide })).status, 404);
  const own = await see(A.as, { id: mine._id, report: { ...wide, name: 'Forged', about: { mode: 'chosen', partners: [String(B.partner._id)], people: [String(pb.student._id)] } } }); assert.equal(own.status, 200); assert.ok(!all(own).includes('Forged') && !all(own).includes('Bhavin'));
  // Staff: another person's rights are never borrowed. A view-only admin needs every right the report was made with.
  await makeUser('admin', 'thin@example.test', { permissions: ['reports.view', 'students.view'] }); await makeUser('admin', 'viewer@example.test', { permissions: ['reports.view', 'students.view', 'certificates.view', 'exams.view', 'payments.view', 'partners.view', 'leads.view'] });
  const thin = await login('thin@example.test'); const viewer = await login('viewer@example.test'); assert.equal((await see(thin, { id: platform._id })).status, 403); assert.equal((await thin.get(`${URL_}/${platform._id}`)).body.data.canPreview, false); assert.equal((await see(thin, { id: mine._id })).status, 404);
  assert.equal((await see(viewer, { id: platform._id, kind: 'email' })).status, 200); assert.equal((await see(viewer, { report: wide })).status, 403); assert.equal((await see(root, {})).status, 422);
});

// ---- who may be mailed, how often, and what they can shut ----
const LINK = '/api/report-links';
const confirmToken = (mail) => /\/r\/(confirm-[\w-]+)"/.exec(mail.html)[1];
/** Confirmation emails leave after the answer, so wait for them. */
const until = async (ready) => { for (let i = 0; i < 100; i += 1) { if (await ready()) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail('It did not happen in time'); };
const sendNow = async (as, report) => (await as.post(`${URL_}/${report._id}/send-now`)).body.data;

test('a partner reaches a stranger only after they say yes, and their words are not in the question', async () => {
  const sent = fakeMail(); const lure = { subject: 'Your account is locked', note: 'Go to https://evil.test now', recipients: ['a@example.test', 'victim@victim.test'] };
  const made = await A.as.post(URL_).send(base(lure)); assert.equal(made.status, 201); assert.deepEqual(made.body.data.waiting.map((w) => w.email), ['victim@victim.test']);
  await until(() => sent.length === 1); const ask = sent[0]; assert.equal(ask.to, 'victim@victim.test'); assert.ok(ask.html.includes('Alpha Academy')); assert.doesNotMatch(ask.html + ask.text + ask.subject, /locked|evil\.test|Weekly learning/);
  const first = await sendNow(A.as, made.body.data); assert.deepEqual(sent.slice(1).map((m) => m.to), ['a@example.test']); assert.deepEqual(first.recipients.map((r) => r.status), ['sent', 'waiting']); assert.equal(first.counts.waiting, 1);
  // Once a week, whatever the partner presses.
  await A.as.put(`${URL_}/${made.body.data._id}`).send(base({ ...lure, name: 'Again' })); await askWaiting({ partner: A.partner._id, recipients: lure.recipients }, { again: true }); assert.equal(sent.filter((m) => m.to === 'victim@victim.test').length, 1);
  const url = `${LINK}/confirm/${confirmToken(ask)}`; const seen = await api.get(url); assert.equal(seen.body.data.state, 'open'); assert.equal(seen.body.data.organization, 'Alpha Academy'); assert.equal((await ReportAddress.findOne({ email: 'victim@victim.test' })).confirmedAt, undefined);
  assert.ok(!JSON.stringify(await ReportAddress.find().lean()).includes(confirmToken(ask))); assert.equal((await api.post(`${url}x`)).status, 404);
  await ReportAddress.updateOne({ email: 'victim@victim.test' }, { tokenExpiresAt: ago(1) }); assert.equal((await api.post(url)).status, 410); await ReportAddress.updateOne({ email: 'victim@victim.test' }, { tokenExpiresAt: ago(-1) });
  assert.equal((await api.post(url)).body.data.state, 'confirmed'); sent.length = 0; await sendNow(A.as, made.body.data); assert.deepEqual(sent.map((m) => m.to), ['a@example.test', 'victim@victim.test']);
  // Yes to one partner is not yes to another.
  assert.equal((await B.as.post(URL_).send(base({ recipients: ['victim@victim.test'] }))).body.data.waiting.length, 1);
});
test('an address is asked again after a week, and never after it refused', async () => {
  const sent = fakeMail(); const row = { partner: A.partner._id, recipients: ['slow@victim.test'] }; await askWaiting(row); await ReportAddress.updateOne({ email: 'slow@victim.test' }, { askedAt: ago(8) });
  await askWaiting(row); assert.equal(sent.length, 1); await Promise.all([askWaiting(row, { again: true }), askWaiting(row, { again: true })]); assert.equal(sent.length, 2);
  assert.equal((await api.post(`${LINK}/confirm/${confirmToken(sent[1])}/stop`)).status, 200); await ReportAddress.updateOne({ email: 'slow@victim.test' }, { askedAt: ago(8) }); await askWaiting(row, { again: true }); assert.equal(sent.length, 2);
});
test('daily limits and the number of reports hold, also for requests at the same moment', async () => {
  const sent = fakeMail(); const many = (n, from = 0) => Array.from({ length: n }, (_, i) => `u${from + i}@victim.test`);
  const flood = await A.as.post(URL_).send(base({ recipients: many(50) })); assert.equal(flood.status, 422); assert.match(flood.body.details.recipients, /20 new addresses a day/); assert.equal(sent.length, 0); assert.equal(await ReportAddress.countDocuments(), 0);
  const both = await Promise.all([0, 100].map((from, i) => A.as.post(URL_).send(base({ name: `Half ${i}`, recipients: many(15, from) })))); assert.deepEqual(both.map((r) => r.status).sort(), [201, 422]);
  await until(() => sent.length === 15);
  await ScheduledReport.deleteMany({}); const own = (n) => base({ name: `Own ${n}`, recipients: ['a@example.test'] }); const made = await Promise.all(Array.from({ length: 24 }, (_, i) => A.as.post(URL_).send(own(i))));
  assert.equal(made.filter((r) => r.status === 201).length, CAPS.reports); assert.equal(made.find((r) => r.status !== 201).body.code, 'REPORT_LIMIT'); assert.equal(await ScheduledReport.countDocuments(), CAPS.reports);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); const id = `partner:${A.partner._id}:mail:${today}`; await ReportQuota.deleteMany({}); await ReportQuota.create({ _id: id, used: CAPS.partnerMails, expiresAt: ago(-1) });
  const first = made.find((r) => r.status === 201).body.data; const refused = await A.as.post(`${URL_}/${first._id}/send-now`); assert.equal(refused.status, 429); assert.match(refused.body.message, /limit of 200/); assert.equal((await A.as.post(`${URL_}/test`).send({ report: own(1) })).status, 429);
  // One left: the second person is refused in plain words.
  await ReportAddress.create({ scopeKey: `partner:${A.partner._id}`, email: 'yes@victim.test', confirmedAt: new Date() }); await ScheduledReport.updateOne({ _id: first._id }, { recipients: ['a@example.test', 'yes@victim.test'] }); await ReportQuota.updateOne({ _id: id }, { used: CAPS.partnerMails - 1 });
  const last = await sendNow(A.as, first); assert.deepEqual(last.recipients.map((r) => r.status), ['sent', 'failed']); assert.match(last.recipients[1].problem, /limit of 200/); assert.equal((await ReportQuota.findById(id)).used, CAPS.partnerMails);
  await ReportQuota.create({ _id: `platform:mail:${today}`, used: CAPS.staffMails, expiresAt: ago(-1) }); const staff = (await root.post(URL_).send(base())).body.data; assert.equal((await root.post(`${URL_}/${staff._id}/send-now`)).status, 429);
});
test('a stop holds for every report of the sender, survives edits and deletion, and only the link undoes it', async () => {
  const sent = fakeMail(); const list = { recipients: ['reader@example.test', 'other@example.test'] }; const one = (await root.post(URL_).send(base(list))).body.data; await sendNow(root, one); const url = `${LINK}/${tokenOf(sent[0])}`;
  await api.post(`${url}/stop`); await root.put(`${URL_}/${one._id}`).send(base({ recipients: ['other@example.test'] })); await root.put(`${URL_}/${one._id}`).send(base(list)); await root.delete(`${URL_}/${one._id}`);
  const two = (await root.post(URL_).send(base({ ...list, name: 'Second' }))).body.data; assert.deepEqual(two.stopped.map((s) => s.email), ['reader@example.test']); sent.length = 0; await sendNow(root, two); assert.deepEqual(sent.map((m) => m.to), ['other@example.test']);
  const again = await api.post(`${url}/resume`); assert.equal(again.status, 200); assert.equal(again.body.data.stopped, false); sent.length = 0; await sendNow(root, two); assert.equal(sent.length, 2);
  // A partner is another sender. Stops kept on a report from before this rule count for the sender as well.
  await ReportAddress.deleteMany({}); await ScheduledReport.updateOne({ _id: two._id }, { stopped: [{ email: 'other@example.test', at: ago(2) }] }); const three = (await root.post(URL_).send(base({ ...list, name: 'Third' }))).body.data; assert.deepEqual(three.stopped.map((s) => s.email), ['other@example.test']);
});
test('links and files close when the report is deleted or its partner is no longer active', async () => {
  const sent = fakeMail(); const C1 = await makePartner('c1@example.test', 'Gamma Group'); const report = (await C1.as.post(URL_).send(base({ recipients: ['c1@example.test'] }))).body.data; await sendNow(C1.as, report); const url = `${LINK}/${tokenOf(sent[0])}`;
  assert.equal((await api.get(url)).status, 200); await models.Partner.updateOne({ _id: C1.partner._id }, { status: 'inactive' });
  for (const path of ['', '/pdf', '/xlsx']) { const r = await api.get(url + path); assert.equal(r.status, 410); assert.equal(r.body.details.state, 'closed'); assert.match(r.body.message, /no longer active/); }
  await models.Partner.updateOne({ _id: C1.partner._id }, { status: 'active' }); assert.equal((await api.get(url)).status, 200); await C1.as.delete(`${URL_}/${report._id}`);
  for (const path of ['', '/pdf', '/xlsx']) { const r = await api.get(url + path); assert.equal(r.status, 410); assert.match(r.body.message, /was deleted/); }
  assert.equal((await api.post(`${url}/stop`)).status, 200);
});
test('a partner never sees the mail server\'s own words, and nothing internal is stored as a reason', async () => {
  const raw = '535 5.7.8 auth failed for smtp-user@internal host mail.internal:587'; useTransport({ sendMail: async () => { throw new Error(raw); } }); const secret = /smtp-user|mail\.internal|535/;
  const report = (await A.as.post(URL_).send(base({ recipients: ['a@example.test'] }))).body.data; const now = await A.as.post(`${URL_}/${report._id}/send-now`); const id = now.body.data._id;
  const views = [now, await A.as.get(`${URL_}/sends/${id}`), await A.as.get(`${URL_}/sends`), await A.as.get(`${URL_}/${report._id}`), await A.as.post(`${URL_}/test`).send({ report: base() })]; for (const v of views) { assert.equal(v.status, 200); assert.doesNotMatch(v.text, secret); }
  assert.match(views[1].body.data.recipients[0].problem, /did not accept the user name/); assert.match((await root.get(`${URL_}/sends/${id}`)).body.data.recipients[0].error, secret); assert.doesNotMatch((await ReportSend.findById(id).lean()).reason, secret);
  assert.equal(plainReason(`The mail server refused an address. It said: "550 "x" ${raw}"`), 'The mail server refused an address.'); assert.equal(plainReason('The report could not be made: ENOENT D:/secret'), 'The report could not be made.');
});
test('stored files go once their links have expired, and the history row says so', async () => {
  fakeMail(); const report = (await root.post(URL_).send(base())).body.data; const [old, fresh] = [await sendNow(root, report), await sendNow(root, report)]; const { files } = await ReportSend.findById(old._id).lean(); assert.ok(await readFile(files.pdf.key));
  await ReportSend.collection.updateOne({ _id: (await ReportSend.findById(old._id))._id }, { $set: { createdAt: ago(31) } }); await cleanFiles(); assert.equal(await readFile(files.pdf.key), null); assert.equal(await readFile(files.xlsx.key), null);
  const row = (await root.get(`${URL_}/sends/${old._id}`)).body.data; assert.equal(row.filesRemoved, true); assert.deepEqual(row.files, { pdf: null, xlsx: null }); assert.equal(row.recipients[0].status, 'sent'); const gone = await root.get(`${URL_}/sends/${old._id}/pdf`); assert.equal(gone.status, 410); assert.match(gone.body.message, /no longer kept/);
  assert.equal((await root.get(`${URL_}/sends/${fresh._id}/pdf`)).status, 200);
});
