import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { after, before } from 'node:test';
import supertest from 'supertest';

// Each test file gets its own temporary database and storage folder; nothing touches real data.
const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'cert-test-'));
Object.assign(process.env, {
  NODE_ENV: 'test', MONGODB_URI: 'mongodb://unused', JWT_ACCESS_SECRET: 'x'.repeat(40), IP_HASH_SECRET: 'y'.repeat(20),
  APP_URL: 'https://certs.example.test', STORAGE_DIR: storage, SMTP_HOST: '', MAX_IMPORT_ROWS: '5000',
  RAZORPAY_KEY_ID: 'rzp_test_key', RAZORPAY_KEY_SECRET: 'rzp_secret', RAZORPAY_WEBHOOK_SECRET: 'hook_secret',
});
const { default: app } = await import('../app.js');
const { connectDb, disconnectDb } = await import('../config/db.js');
const { ensureTemplates } = await import('../services/certificateService.js');
export const models = Object.fromEntries(await Promise.all(['User', 'Student', 'Partner', 'Course', 'Enrollment', 'Exam', 'Question', 'ExamAttempt', 'Certificate', 'Payment', 'Pricing', 'Lead', 'ExcelUpload', 'Notification', 'AuditLog', 'VerificationLog', 'Setting', 'Session', 'LessonProgress']
  .map(async (n) => [n, (await import(`../models/${n}.js`)).default])));
export const api = supertest(app);
export const PASSWORD = 'Password123';

if (!process.env.TEST_MONGO_URI) throw new Error('Run tests with "npm test" (it starts a temporary database)');
before(async () => { await connectDb(`${process.env.TEST_MONGO_URI}t_${crypto.randomBytes(6).toString('hex')}`); await ensureTemplates(); });
after(async () => { await disconnectDb(); fs.rmSync(storage, { recursive: true, force: true }); });

let hash;
export async function makeUser(role, email, extra = {}) {
  hash ??= await models.User.hashPassword(PASSWORD);
  return models.User.create({ name: extra.name ?? 'Test User', email, role, passwordHash: hash, ...extra });
}
export async function login(email, password = PASSWORD) {
  const res = await api.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email}: ${res.status} ${res.body.message}`);
  const token = res.body.data.accessToken;
  const call = (method) => (url) => api[method](url).set('Authorization', `Bearer ${token}`);
  return { token, cookie: res.headers['set-cookie']?.[0], get: call('get'), post: call('post'), put: call('put'), delete: call('delete') };
}
export async function makeAdmin(email = 'root@example.test') { await makeUser('super_admin', email); return login(email); }
export async function makeStudent(email, name = 'Asha Rao') {
  const user = await makeUser('student', email, { name });
  const student = await models.Student.create({ user: user._id, name, email, source: 'admin' });
  return { student, as: await login(email) };
}
export async function makePartner(email, organizationName) {
  const user = await makeUser('partner', email);
  const partner = await models.Partner.create({ user: user._id, organizationName, contactPerson: 'Contact', email, phone: '9999999999', status: 'active' });
  return { partner, as: await login(email) };
}
let n = 0;
export const makeCourse = (extra = {}) => { n += 1; return models.Course.create({
  title: `Course ${n}`, code: `C${n}`, slug: `course-${n}`, certificateTypes: ['attendance', 'completion', 'expert'], isPublished: true,
  materials: [{ title: 'One', type: 'text', body: 'a' }, { title: 'Two', type: 'text', body: 'b' }],
  eligibility: { attendance: { totalSessions: 10, thresholdPercent: 75 }, completion: { requiredProgressPercent: 100, minAttendancePercent: 0 }, expert: {} }, ...extra,
}); };

// ---- fake Razorpay at the network boundary ----
export const razorpay = { orders: new Map(), payments: new Map(), refunds: [] };
globalThis.fetch = async (url, { method, body }) => {
  const route = String(url).replace('https://api.razorpay.com/v1', '');
  const json = body ? JSON.parse(body) : {};
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });
  if (method === 'POST' && route === '/orders') { const o = { id: `order_${crypto.randomBytes(6).toString('hex')}`, status: 'created', amount_paid: 0, ...json }; razorpay.orders.set(o.id, o); return reply(o); }
  const refund = /^\/payments\/(.+)\/refund$/.exec(route);
  if (refund) { const x = { id: `rfnd_${razorpay.refunds.length}`, payment_id: refund[1], ...json }; razorpay.refunds.push(x); return reply(x); }
  const found = route.startsWith('/orders/') ? razorpay.orders.get(route.slice(8)) : razorpay.payments.get(route.slice(10));
  return found ? reply(found) : reply({ error: { description: 'not found' } }, 400);
};
export const sign = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');
export function capture(orderId, overrides = {}) {
  const o = razorpay.orders.get(orderId);
  const p = { id: `pay_${crypto.randomBytes(6).toString('hex')}`, order_id: orderId, amount: o.amount, currency: 'INR', status: 'captured', ...overrides };
  razorpay.payments.set(p.id, p);
  return p;
}
export function sendWebhook(event, payload, { eventId = crypto.randomUUID(), secret = 'hook_secret' } = {}) {
  const raw = JSON.stringify({ event, payload });
  return api.post('/api/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', sign(raw, secret)).set('x-razorpay-event-id', eventId).send(raw);
}
