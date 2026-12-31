// The app as it runs on Vercel: no timers, no lasting disk, several copies at once. Everything outside is replaced by fakes.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { after, beforeEach, test } from 'node:test';
import express from 'express';
import { rateLimit } from 'express-rate-limit';

const SECRET = 'cron-secret-for-tests-only';
Object.assign(process.env, { VERCEL: '1', CRON_SECRET: SECRET, BLOB_STORE_ID: 'store_test', BLOB_READ_WRITE_TOKEN: '', MAX_UPLOAD_MB: '20', TRUST_PROXY: '0', MAIL_FROM: 'sender@example.test' });

// What Vercel puts in place around each request.
const scope = new AsyncLocalStorage();
const pending = [];
globalThis[Symbol.for('@vercel/request-context')] = { get: () => scope.getStore() ?? { waitUntil: (p) => pending.push(p) } };
const settled = async () => { while (pending.length) await pending.shift(); };

const { api, makeAdmin, makePartner, makeStudent, models, PASSWORD } = await import('./helpers.js');
const { default: env } = await import('../config/env.js');
const { deliverAll, queueEmails, useTransport } = await import('../services/emailService.js');
const { patience } = await import('../controllers/cronController.js');
const { jobs, runJobs, runJobsSoon } = await import('../services/worker.js');
const { readFile, removeFile, saveFile, useBlobClient } = await import('../services/storageService.js');
const { default: SharedLimitStore } = await import('../utils/sharedLimitStore.js');
const { default: RateLimit } = await import('../models/RateLimit.js');
const { sendFile } = await import('../utils/http.js');

const blobs = new Map();
const calls = [];
const fakeStore = {
  put: async (key, body, options) => { calls.push(options); blobs.set(key, Buffer.from(body)); return { pathname: key }; },
  get: async (key, options) => { calls.push(options); return blobs.has(key) ? { statusCode: 200, stream: new Blob([blobs.get(key)]).stream() } : null; },
  del: async (key) => { blobs.delete(key); },
};
useBlobClient(fakeStore);
let inbox = [];
const mail = { sendMail: async (m) => { await new Promise((r) => { setTimeout(r, 1); }); inbox.push(m); return {}; } };
beforeEach(() => { inbox = []; });
after(() => useTransport(null));
const cron = (secret = SECRET) => api.get('/api/cron').set('Authorization', `Bearer ${secret}`);

test('settings are adjusted for Vercel', async () => {
  assert.equal(env.MAX_UPLOAD_MB, 4);
  assert.equal(env.TRUST_PROXY, 1);
  assert.equal((await api.get('/api/settings')).body.data.maxUploadMb, 4);
  const read = (extra) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', "import e from './config/env.js'; console.log('\\n' + JSON.stringify([e.onVercel, e.MAX_UPLOAD_MB, e.TRUST_PROXY, e.useBlob]))"], { env: { ...process.env, ...extra }, encoding: 'utf8' }).trim().split('\n').at(-1));
  assert.deepEqual(read({ VERCEL: '' }), [false, 20, 0, false], 'a normal server is unchanged');
  assert.deepEqual(read({ VERCEL: '', BLOB_READ_WRITE_TOKEN: 'x' }), [false, 20, 0, true]);
});

test('cron needs the secret and runs every job', async () => {
  assert.equal((await api.get('/api/cron')).status, 401);
  assert.equal((await cron('wrong')).status, 401);
  assert.equal((await cron(`${SECRET}x`)).status, 401);
  const res = await cron();
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.jobs.map((j) => j.result), jobs.map(() => 'done'));
  const both = await Promise.all([cron(), cron()]);
  assert.ok(both.every((r) => r.status === 200), 'overlapping calls are safe');
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', "import e from './config/env.js'; import { cron } from './controllers/cronController.js'; if (e.CRON_SECRET) throw new Error('set'); await cron({ get() {} }, {}).catch((err) => console.log('answer', err.status, err.code)); process.exit()"], { env: { ...process.env, CRON_SECRET: '' }, encoding: 'utf8' });
  assert.match(out, /answer 503 CRON_OFF/);
});

test('one failing job does not stop the others, and a slow one is answered early', async () => {
  const ran = [];
  const result = await runJobs([{ name: 'bad', run: async () => { throw new Error('expected in this test'); } }, { name: 'good', run: async () => { ran.push('good'); } }]);
  assert.deepEqual(result, [{ name: 'bad', result: 'failed' }, { name: 'good', result: 'done' }]);
  assert.deepEqual(ran, ['good']);

  let release;
  const slow = { name: 'slow', every: 1, run: () => new Promise((r) => { release = r; }) };
  jobs.push(slow);
  const wait = patience.ms; patience.ms = 100;
  try {
    const res = await cron();
    assert.equal(res.status, 202);
    assert.equal(res.body.data.running, true);
    assert.ok(pending.length, 'Vercel is told to wait for the rest');
  } finally { patience.ms = wait; jobs.splice(jobs.indexOf(slow), 1); release(); }
  await settled();
});

test('cron says so when a job fails', async () => {
  const bad = { name: 'bad', every: 1, run: async () => { throw new Error('expected in this test'); } };
  jobs.push(bad);
  try {
    const res = await cron();
    assert.equal(res.status, 500); assert.equal(res.body.code, 'JOBS_FAILED');
    assert.equal(res.body.data.jobs.at(-1).result, 'failed');
  } finally { jobs.splice(jobs.indexOf(bad), 1); }
});

test('a certificate can be downloaded while file storage is down', async () => {
  const { getPdf } = await import('../services/certificateService.js');
  const id = (n) => `64b00000000000000000000${n}`;
  const cert = await models.Certificate.create({ certificateId: 'CERT-2026-ST0RAGE1', student: id(1), course: id(2), enrollment: id(3), type: 'completion', source: 'manual', studentName: 'Asha', courseName: 'Safety', organizationName: 'Org', issueDate: new Date(), fileKey: 'certificates/gone.pdf' });
  const down = async () => { throw new Error('storage down, expected in this test'); };
  useBlobClient({ put: down, get: down, del: down });
  try { assert.equal((await getPdf(cert)).subarray(0, 4).toString(), '%PDF'); } finally { useBlobClient(fakeStore); }
});

test('an order left half finished is claimed by one process only', async () => {
  const { partner } = await makePartner('claims@example.test', 'Claims College');
  const { student } = await makeStudent('claimed@example.test');
  const course = await (await import('./helpers.js')).makeCourse();
  const snapshot = { currency: 'INR', groups: [], lines: [], charges: [], subtotal: 1000, total: 1000 };
  const enrollment = await models.Enrollment.create({ student: student._id, course: course._id, partner: partner._id, source: 'partner', status: 'pending_payment', entitlements: [{ certificateType: 'completion', status: 'pending' }] });
  const order = await models.Payment.create({ orderRef: 'ORD-CLAIM0001', partner: partner._id, purpose: 'student_upload', upload: partner._id, items: [{ enrollment: enrollment._id, certificateType: 'completion' }], amount: 1000, currency: 'INR', method: 'offline', status: 'successful', paidAt: new Date(), idempotencyKey: 'claim-1', pricingSnapshot: snapshot });
  await models.Enrollment.updateOne({ _id: enrollment._id }, { 'entitlements.0.payment': order._id });
  await models.Payment.collection.updateOne({ _id: order._id }, { $set: { updatedAt: new Date(Date.now() - 3_600_000) } });
  const { retryUnfulfilled } = await import('../services/paymentService.js');
  await Promise.all([retryUnfulfilled(), retryUnfulfilled(), retryUnfulfilled()]);
  assert.ok((await models.Payment.findById(order._id)).fulfilledAt);
  assert.equal(await models.Notification.countDocuments({ template: 'courseEnrolled', to: 'claimed@example.test' }), 1);
});

test('a large order that is stopped halfway tells every student exactly once', async () => {
  const { retryUnfulfilled } = await import('../services/paymentService.js');
  const { makeCourse } = await import('./helpers.js');
  const admin = await makeAdmin('halfway-root@example.test');
  const { partner } = await makePartner('halfway@example.test', 'Halfway College');
  const course = await makeCourse({ title: 'Halfway', code: 'HALF' });
  const users = await models.User.insertMany(Array.from({ length: 170 }, (_, i) => ({ name: 'Half Way', email: `half${i}@example.test`, role: 'student' })));
  const students = await models.Student.insertMany(users.map((u) => ({ user: u._id, name: u.name, email: u.email, source: 'partner' })));
  const enrollments = await models.Enrollment.insertMany(students.map((st) => ({ student: st._id, course: course._id, partner: partner._id, source: 'partner', status: 'pending_payment', entitlements: [{ certificateType: 'completion', status: 'pending' }] })));
  const order = await models.Payment.create({ orderRef: 'ORD-HALFWAY01', partner: partner._id, purpose: 'student_upload', upload: course._id, items: enrollments.map((e) => ({ enrollment: e._id, certificateType: 'completion' })), amount: 1000, pricingSnapshot: { currency: 'INR', groups: [], lines: [], charges: [], subtotal: 1000, total: 1000 } });
  await models.Enrollment.updateMany({ _id: { $in: enrollments.map((e) => e._id) } }, { 'entitlements.0.payment': order._id });

  // The database fails during the third slice, as if the server had been stopped there.
  const real = models.Notification.insertMany; let batches = 0;
  models.Notification.insertMany = function insertMany(rows, ...rest) {
    if (rows[0]?.template === 'courseEnrolled') { batches += 1; if (batches === 3) return Promise.reject(new Error('stopped, expected in this test')); }
    return real.call(this, rows, ...rest);
  };
  try {
    assert.equal((await admin.post(`/api/admin/payments/${order._id}/offline`).send({ reference: 'BANK-1' })).status, 200);
    await settled();
  } finally { models.Notification.insertMany = real; }
  const now = () => models.Payment.findById(order._id).lean();
  assert.equal((await now()).fulfilledAt, undefined, 'not marked as done');
  assert.equal((await now()).fulfilledCount, 100);
  await retryUnfulfilled(); await settled();
  assert.equal((await now()).fulfilledCount, 100, 'left alone while another process may hold it');

  // The lease runs out. The next run has no time left and hands over; the one after that finishes.
  await models.Payment.updateOne({ _id: order._id }, { leaseUntil: new Date(Date.now() - 1) });
  await scope.run({ deadline: Date.now() + 1000, waitUntil: (p) => pending.push(p) }, async () => { await retryUnfulfilled(); await settled(); });
  assert.equal((await now()).fulfilledCount, 100);
  await Promise.all([retryUnfulfilled(), retryUnfulfilled()]); await settled();
  assert.ok((await now()).fulfilledAt);
  const enrolled = await models.Notification.find({ template: 'courseEnrolled', to: /^half/ }).lean();
  assert.equal(enrolled.length, 170); assert.equal(new Set(enrolled.map((n) => n.to)).size, 170);
  const invited = await models.Notification.find({ template: 'accountCreated', to: /^half/ }).lean();
  assert.equal(invited.length, 170); assert.equal(new Set(invited.map((n) => n.to)).size, 170);
  assert.equal(await models.Enrollment.countDocuments({ announceFor: { $exists: true } }), 0);
});

test('traffic moves the jobs along at most once a minute', async () => {
  const at = Date.now() + 1e9;
  assert.deepEqual([runJobsSoon(at), runJobsSoon(at + 59_000), runJobsSoon(at + 60_000)], [true, false, true]);
  await settled();
});

test('email leaves right after it is queued, and a big batch is sent completely', async () => {
  useTransport(mail);
  assert.equal((await api.post('/api/leads').send({ name: 'Asha', email: 'asha@example.test', source: 'Contact form', enquiryType: 'contact' })).status, 201);
  await settled();
  assert.deepEqual(inbox.map((m) => m.to), ['asha@example.test']);
  const people = Array.from({ length: 130 }, (_, i) => `p${i}@example.test`);
  await Promise.all([0, 1].map((half) => queueEmails(people.filter((_, i) => i % 2 === half).map((to) => ({ to, template: 'leadAck', data: { name: 'A' } })))));
  await settled();
  assert.equal(inbox.length, 131);
  assert.equal(new Set(inbox.map((m) => m.to)).size, 131, 'nobody gets it twice');
  assert.equal(await models.Notification.countDocuments({ status: { $in: ['queued', 'sending'] } }), 0);
  // With almost no time left it stops, and a later call still works.
  await scope.run({ deadline: Date.now() + 1000, waitUntil: (p) => pending.push(p) }, async () => { await queueEmails([{ to: 'late@example.test', template: 'leadAck', data: { name: 'A' } }]); await settled(); });
  assert.equal(inbox.length, 131);
  await deliverAll();
  assert.equal(inbox.length, 132);
  useTransport(null);
});

test('files live in a private Blob store', async () => {
  calls.length = 0;
  const key = await saveFile('certificates/A.pdf', Buffer.from('%PDF'));
  assert.equal(key, 'certificates/A.pdf');
  assert.equal(String(await readFile(key)), '%PDF');
  assert.ok(calls.length && calls.every((o) => o.access === 'private'));
  await removeFile(key);
  assert.equal(await readFile(key), null);
  await assert.rejects(saveFile('../outside', Buffer.from('x')));
  assert.deepEqual(fs.readdirSync(env.storageRoot), [], 'nothing is written to the disk');
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', "import { saveFile } from './services/storageService.js'; await saveFile('a/b', Buffer.from('x')).catch((e) => console.log(e.status, e.code, e.message))"], { env: { ...process.env, BLOB_STORE_ID: '' }, encoding: 'utf8' });
  assert.match(out, /503 STORAGE_OFF File storage is not set up/);
});

test('sign-in limits are shared by every copy of the app and count exactly', async () => {
  const copy = () => { const app = express(); app.set('trust proxy', 1); app.use(rateLimit({ windowMs: 60_000, limit: 5, store: new SharedLimitStore('test') })); app.get('/', (_req, res) => res.json({})); return app.listen(0, '127.0.0.1'); };
  const servers = [copy(), copy()];
  await Promise.all(servers.map((s) => new Promise((r) => { s.once('listening', r); })));
  const hit = (i, ip) => new Promise((resolve, reject) => { http.get({ port: servers[i % 2].address().port, host: '127.0.0.1', headers: { 'x-forwarded-for': ip } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject); });
  const answers = await Promise.all(Array.from({ length: 12 }, (_, i) => hit(i, '203.0.113.9')));
  assert.equal(answers.filter((s) => s === 200).length, 5);
  assert.equal(await hit(0, '203.0.113.10'), 200, 'someone else is not affected');
  servers.forEach((s) => s.close());
  assert.ok(!JSON.stringify(await RateLimit.find().lean()).includes('203.0.113'), 'no address is stored');
  const store = new SharedLimitStore('window'); store.init({ windowMs: 50 });
  await store.increment('k'); assert.equal((await store.increment('k')).totalHits, 2);
  await new Promise((r) => { setTimeout(r, 80); });
  assert.equal((await store.increment('k')).totalHits, 1, 'a new window starts even before the old record is removed');
  await api.post('/api/auth/login').send({ email: 'nobody@example.test', password: 'x' });
  assert.ok(await RateLimit.exists({ _id: /^auth:/ }));
});

test('a file above 4.5 MB is streamed and arrives complete', async () => {
  const big = crypto.randomBytes(9 * 1024 * 1024);
  const app = express();
  app.get('/', (_req, res) => sendFile(res, { buffer: big, filename: 'big.zip', type: 'application/zip' }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => { server.once('listening', r); });
  const { headers, body } = await new Promise((resolve, reject) => { http.get({ port: server.address().port, host: '127.0.0.1' }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => resolve({ headers: r.headers, body: Buffer.concat(c) })); }).on('error', reject); });
  server.close();
  assert.equal(headers['transfer-encoding'], 'chunked');
  assert.ok(body.equals(big));
});

test('a file above the limit is refused with the limit in the message', async () => {
  const { as } = await makePartner('large@example.test', 'Large College');
  const res = await as.post('/api/partners/upload-excel').attach('file', Buffer.alloc(4.2 * 1024 * 1024 + 1), 'a.csv');
  assert.equal(res.status, 413);
  assert.match(res.body.message, /limit is 4 MB/);
});

test('vercel.json repeats the security headers of the app and stays inside the free plan', async () => {
  const config = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const { headers } = await api.get('/api/health');
  const ours = Object.fromEntries(config.headers[0].headers.map((h) => [h.key.toLowerCase(), h.value]));
  const names = /^(content-security-policy|cross-origin-(opener|resource)-policy|origin-agent-cluster|referrer-policy|strict-transport-security|x-(?!powered).*)$/;
  assert.deepEqual(ours, Object.fromEntries(Object.entries(headers).filter(([k]) => names.test(k))));
  const pages = new RegExp(`^${config.headers[0].source}$`);
  assert.deepEqual(['/', '/login', '/admin/verify/x', '/api/health', '/verify/CERT-1', '/robots.txt', '/sitemap.xml'].map((p) => pages.test(p)), [true, true, true, false, false, false, false]);
  assert.match(config.crons[0].schedule, /^\d+ \d+ \* \* \*$/);
  assert.ok(config.functions['api/index.js'].maxDuration <= 300);
});

test('api/index.js answers the API and the verification page', async (t) => {
  const { default: handler } = await import('../../api/index.js');
  const server = handler.listen(0, '127.0.0.1');
  await new Promise((r) => { server.once('listening', r); });
  const realFetch = globalThis.fetch;
  t.after(() => { server.close(); globalThis.fetch = realFetch; });
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (path, options = {}) => new Promise((resolve, reject) => {
    const req = http.request(base + path, options, (r) => { let text = ''; r.on('data', (d) => { text += d; }); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, text })); });
    req.on('error', reject); req.end(options.body);
  });
  assert.equal(JSON.parse((await get('/api/health')).text).data.database, 'connected');
  await makeAdmin('entry@example.test');
  const login = await get('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'entry@example.test', password: PASSWORD }) });
  const { accessToken } = JSON.parse(login.text).data;
  assert.equal((await get('/api/admin/students?limit=5', { headers: { Authorization: `Bearer ${accessToken}` } })).status, 200);
  assert.equal((await get('/api/nothing')).status, 404);

  const { student } = await makeStudent('verified@example.test');
  const course = await (await import('./helpers.js')).makeCourse();
  await models.Certificate.create({ certificateId: 'CERT-2026-VERCEL00', student: student._id, course: course._id, enrollment: student._id, type: 'completion', studentName: 'Asha', courseName: 'Safety', organizationName: 'Org', issueDate: new Date(), source: 'manual' });
  if (!fs.existsSync(env.frontendDist)) {
    let asked = 0; let page = 500;
    globalThis.fetch = async (url) => { asked += 1; assert.equal(url, `${env.APP_URL}/index.html`); return new Response('<html><head><title>x</title></head><body><div id="root"></div></body></html>', { status: page }); };
    assert.equal((await get('/verify/CERT-2026-VERCEL00')).status, 503);
    page = 200; await get('/verify/CERT-2026-VERCEL00'); await get('/verify/OTHER');
    assert.equal(asked, 2, 'the page is kept after the first good answer');
  }
  assert.match((await get('/verify/CERT-2026-VERCEL00')).text, /og:title" content="Safety: verified completion certificate"/);
  await settled(); // the search backfill must end before the database is closed
});
