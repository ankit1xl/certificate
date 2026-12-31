import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, login, makeAdmin, makePartner, makeStudent, makeUser, models, PASSWORD } from './helpers.js';

const linkToken = async (email) => {
  // The raw token only exists in the email, so issue one through the service.
  const { createPasswordLink } = await import('../services/authService.js');
  return new URL(await createPasswordLink((await models.User.findOne({ email }))._id, 5)).searchParams.get('token');
};

test('login, refresh rotation, replay detection and logout', async () => {
  await makeUser('admin', 'a@example.test');
  const s = await login('a@example.test');
  assert.match(s.cookie, /HttpOnly/i);
  assert.match(s.cookie, /SameSite=Strict/i);
  const first = await api.post('/api/auth/refresh').set('Cookie', s.cookie);
  assert.equal(first.status, 200);
  const rotated = first.headers['set-cookie'][0];
  assert.notEqual(rotated.split(';')[0], s.cookie.split(';')[0]);
  assert.equal((await api.post('/api/auth/refresh').set('Cookie', s.cookie)).status, 200, 'second tab inside the grace period');
  await models.Session.updateMany({}, { rotatedAt: new Date(Date.now() - 60_000) });
  assert.equal((await api.post('/api/auth/refresh').set('Cookie', s.cookie)).status, 401, 'old token replayed');
  assert.equal((await api.post('/api/auth/refresh').set('Cookie', rotated)).status, 401, 'replay ends the session');
  const again = await login('a@example.test');
  await api.post('/api/auth/logout').set('Cookie', again.cookie);
  assert.equal((await again.get('/api/auth/security')).status, 401, 'access token dies with the session');
});

test('five wrong passwords block further tries from there; reset unblocks and works once', async () => {
  await makeUser('admin', 'lock@example.test');
  for (let i = 0; i < 5; i += 1) assert.equal((await api.post('/api/auth/login').send({ email: 'lock@example.test', password: 'wrong' })).status, 401);
  assert.equal((await api.post('/api/auth/login').send({ email: 'lock@example.test', password: PASSWORD })).status, 429);
  // An address without an account answers the same way, so nobody can find out who has one.
  const ghost = { email: 'ghost@example.test', password: 'wrong' };
  for (let i = 0; i < 5; i += 1) assert.equal((await api.post('/api/auth/login').send(ghost)).status, 401);
  assert.equal((await api.post('/api/auth/login').send(ghost)).status, 429);
  const token = await linkToken('lock@example.test');
  assert.equal((await api.post('/api/auth/reset-password').send({ token, password: 'short1' })).status, 422);
  assert.equal((await api.post('/api/auth/reset-password').send({ token, password: 'NewPassword1' })).status, 200);
  assert.equal((await api.post('/api/auth/reset-password').send({ token, password: 'NewPassword2' })).status, 400);
  await login('lock@example.test', 'NewPassword1');
});

test('a stranger cannot lock the owner out', async () => {
  const auth = await import('../services/authService.js');
  await makeUser('admin', 'owner@example.test');
  const from = (ip, password) => auth.login({ email: 'owner@example.test', password }, { ip }).then(() => 200, (e) => e.status);
  assert.equal(await from('10.0.0.1', PASSWORD), 200);
  // Parallel guesses are all counted.
  const guesses = await Promise.all(Array.from({ length: 12 }, () => from('10.0.0.2', 'wrong')));
  assert.equal(guesses.filter((s) => s === 401).length, 5);
  assert.equal(await from('10.0.0.2', PASSWORD), 429);
  assert.equal(await from('10.0.0.1', PASSWORD), 200);
  // Guessing from very many addresses stops new places, never one the owner has used before.
  const { default: Attempts } = await import('../utils/attempts.js');
  const all = new Attempts('login-all', 100, 60);
  for (let i = 0; i < 100; i += 1) await all.allow('owner@example.test');
  assert.equal(await from('10.0.0.3', PASSWORD), 429);
  assert.equal(await from('10.0.0.1', PASSWORD), 200);
});

test('asking for a reset cannot flood an inbox or cancel an invitation', async () => {
  const { createPasswordLink } = await import('../services/authService.js');
  const user = await makeUser('student', 'invited@example.test');
  const invite = new URL(await createPasswordLink(user._id, 5, 'invite')).searchParams.get('token');
  for (let i = 0; i < 6; i += 1) assert.equal((await api.post('/api/auth/forgot-password').send({ email: 'invited@example.test' })).status, 200);
  assert.equal(await models.Notification.countDocuments({ to: 'invited@example.test', template: 'passwordReset' }), 3);
  const lead = { name: 'Buy now', email: 'invited@example.test', source: 'Contact page', enquiryType: 'contact' };
  for (let i = 0; i < 4; i += 1) assert.equal((await api.post('/api/leads').send(lead)).status, 201);
  assert.equal(await models.Notification.countDocuments({ to: 'invited@example.test', template: 'leadAck' }), 2);
  assert.equal((await api.post('/api/auth/reset-password').send({ token: invite, password: 'NewPassword1' })).status, 200);
  assert.equal((await api.post('/api/auth/reset-password').send({ token: invite, password: 'NewPassword2' })).status, 400);
});

test('operator injection is refused', async () => {
  assert.equal((await api.post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } })).status, 400);
});

test('roles cannot reach each other and admin permissions are enforced', async () => {
  const { as: student } = await makeStudent('s1@example.test');
  const { as: partner } = await makePartner('p1@example.test', 'Org 1');
  await makeUser('admin', 'limited@example.test', { permissions: ['leads.view'] });
  const limited = await login('limited@example.test');
  for (const url of ['/api/partners/dashboard', '/api/admin/students', '/api/admin/leads']) assert.equal((await student.get(url)).status, 403, url);
  for (const url of ['/api/students/dashboard', '/api/admin/students', '/api/admin/payments']) assert.equal((await partner.get(url)).status, 403, url);
  assert.equal((await limited.get('/api/admin/leads')).status, 200);
  assert.equal((await limited.get('/api/admin/students')).status, 403);
  assert.equal((await limited.get('/api/admin/staff')).status, 403);
  assert.equal((await api.get('/api/admin/students')).status, 401);
});

test('deactivating a student ends access immediately', async () => {
  const admin = await makeAdmin();
  const { student, as } = await makeStudent('off@example.test');
  assert.equal((await as.get('/api/students/profile')).status, 200);
  assert.equal((await admin.put(`/api/admin/students/${student._id}`).send({ isActive: false })).status, 200);
  assert.equal((await as.get('/api/students/profile')).status, 401);
});

test('partner registration needs approval and creates a CRM lead', async () => {
  const admin = await login('root@example.test');
  const body = { organizationName: 'New Org', contactPerson: 'Lee', email: 'new@example.test', phone: '9876543210', address: 'Street', organizationType: 'College', country: 'IN', password: PASSWORD };
  const PDF = Buffer.from('%PDF-1.4 paper');
  const apply = (fields = {}, files = { registration: PDF, tax: PDF }) => {
    const r = api.post('/api/partners/register');
    for (const [k, v] of Object.entries({ ...body, ...fields })) r.field(k, v);
    for (const [k, v] of Object.entries(files)) r.attach(k, v, `${k}.pdf`);
    return r;
  };
  assert.equal((await apply({ gstNumber: 'bad' })).status, 422);
  assert.equal((await apply({ country: 'QQ' })).status, 422);
  const missing = await apply({}, { registration: PDF });
  assert.deepEqual([missing.status, missing.body.code, Object.keys(missing.body.details)], [422, 'DOCUMENT_MISSING', ['tax']]);
  const script = await apply({}, { registration: PDF, tax: Buffer.from('<script>') });
  assert.deepEqual([script.status, Object.keys(script.body.details)], [415, ['tax']]);
  assert.equal((await apply({}, { registration: PDF, tax: PDF, surprise: PDF })).status, 422);
  const huge = Buffer.concat([PDF, Buffer.alloc(3 * 1024 * 1024)]);
  assert.equal((await apply({}, { registration: huge, tax: huge })).status, 413);
  assert.equal(await models.Partner.countDocuments({ email: body.email }), 0);
  assert.equal((await apply()).status, 201);
  assert.equal((await apply()).status, 409);
  // A country without its own list needs only the registration, and an Indian GST number is not kept there.
  assert.equal((await apply({ country: 'IS', email: 'is@example.test', gstNumber: '27ABCDE1234F1Z5' }, { registration: PDF })).status, 201);
  assert.equal((await models.Partner.findOne({ email: 'is@example.test' })).gstNumber, undefined);
  assert.equal((await api.post('/api/auth/login').send({ email: body.email, password: PASSWORD })).body.code, 'PARTNER_NOT_ACTIVE');
  const partner = await models.Partner.findOne({ email: body.email });
  assert.equal((await admin.post(`/api/admin/partners/${partner._id}/status`).send({ status: 'active' })).status, 200);
  const url = `/api/admin/partners/${partner._id}`;
  const detail = await admin.get(url);
  assert.equal(detail.body.data.partner.countryName, 'India');
  assert.deepEqual(detail.body.data.partner.documents.map((d) => d.key), ['registration', 'tax']);
  assert.ok(!JSON.stringify(detail.body).includes('storageKey'));
  const paper = await admin.get(`${url}/documents/tax`).buffer(true).parse((res, done) => { const parts = []; res.on('data', (x) => parts.push(x)); res.on('end', () => done(null, Buffer.concat(parts))); });
  assert.deepEqual([paper.status, paper.headers['content-type'], paper.body.equals(PDF)], [200, 'application/pdf', true]);
  assert.equal((await admin.get(`${url}/documents/other`)).status, 404);
  assert.equal((await admin.post(`${url}/documents/other`).attach('file', PDF, 'gst.pdf')).status, 201);
  assert.equal((await admin.get(`${url}/documents/other`)).status, 200);
  assert.equal((await admin.get(`${url}/documents/registration`)).status, 200);
  const own = await login(body.email);
  assert.equal((await own.get(`${url}/documents/tax`)).status, 403);
  assert.equal((await api.get(`${url}/documents/tax`)).status, 401);
  assert.equal(await models.Lead.countDocuments({ email: body.email }), 1);
});

test('student registration follows the admin setting and does not reveal accounts', async () => {
  const admin = await login('root@example.test');
  const send = () => api.post('/api/auth/register').send({ name: 'Self Made', email: 'self@example.test' });
  assert.equal((await send()).status, 403);
  await admin.put('/api/admin/settings').send({ allowStudentRegistration: true });
  const [a, b] = [await send(), await send()];
  assert.equal(a.status, 202);
  assert.deepEqual(a.body, b.body);
  assert.equal(await models.Student.countDocuments({ email: 'self@example.test' }), 1);
});
