import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, login, makeAdmin, makeCourse, makeStudent, makeUser, models } from './helpers.js';

test('public lead form, bot trap and CRM workflow', async () => {
  const admin = await makeAdmin();
  await admin.put('/api/admin/settings').send({ leadNotificationEmail: 'sales@example.test' });
  const lead = { name: '=HYPERLINK("x")', email: 'lead@example.test', source: 'Contact page', enquiryType: 'contact', message: 'Hi' };
  assert.equal((await api.post('/api/leads').send(lead)).status, 201);
  assert.equal((await api.post('/api/leads').send({ ...lead, website: 'http://spam' })).status, 201);
  assert.equal((await api.post('/api/leads').send({ ...lead, email: 'nope' })).status, 422);
  assert.equal(await models.Lead.countDocuments(), 1);
  assert.deepEqual((await models.Notification.find()).map((n) => n.to).sort(), ['lead@example.test', 'sales@example.test']);

  const staff = await makeUser('admin', 'staff@example.test', { name: 'Sam', permissions: ['leads.manage'] });
  const { _id } = await models.Lead.findOne();
  const updated = (await admin.put(`/api/admin/leads/${_id}`).send({ status: 'converted', assignedTo: String(staff._id), followUpAt: '2027-01-10', note: 'Called' })).body.data;
  assert.equal(updated.history.length, 5);
  assert.ok(updated.convertedAt);
  const { student } = await makeStudent('st@example.test');
  assert.equal((await admin.put(`/api/admin/leads/${_id}`).send({ assignedTo: String(student.user) })).status, 422);
  assert.equal((await admin.get('/api/admin/leads?search=hyper&status=converted')).body.meta.total, 1);
  const csv = await admin.get('/api/admin/leads/export?format=csv').buffer(true).parse((r, cb) => { let s = ''; r.on('data', (d) => { s += d; }); r.on('end', () => cb(null, s)); });
  assert.ok(csv.body.includes("'=HYPERLINK"), 'formula is neutralised');
  const sam = await login('staff@example.test');
  assert.equal((await sam.delete(`/api/admin/leads/${_id}`)).status, 200);
  assert.equal((await admin.get('/api/admin/leads')).body.meta.total, 0);
});

test('dashboard and every report answer in json, xlsx and csv', async () => {
  const admin = await login('root@example.test');
  const dash = (await admin.get('/api/admin/dashboard')).body.data;
  assert.equal(dash.totals.students, 1);
  assert.equal(dash.series.length, 12);
  for (const key of ['certificates-by-type', 'certificates-by-course', 'enrollments', 'partners', 'revenue', 'payments', 'leads', 'growth']) {
    for (const format of ['json', 'xlsx', 'csv']) assert.equal((await admin.get(`/api/admin/reports/${key}?format=${format}&from=2020-01-01&to=2099-12-31`)).status, 200, `${key} ${format}`);
  }
  assert.equal((await admin.get('/api/admin/reports/nope')).status, 404);
});

test('courses: create, publish, archive; public view hides content', async () => {
  const admin = await login('root@example.test');
  const body = {
    title: 'Fire Safety', code: 'fire-1', certificateTypes: ['completion'], isPublished: true, materials: [{ title: 'Secret', type: 'text', body: 'paid text' }],
    eligibility: { attendance: { totalSessions: 0, thresholdPercent: 75 }, completion: { requiredProgressPercent: 100, minAttendancePercent: 0 }, expert: { exam: null } },
  };
  assert.equal((await admin.post('/api/admin/courses').send({ ...body, materials: [{ title: 'x', type: 'link', url: 'javascript:alert(1)' }] })).status, 422);
  const course = (await admin.post('/api/admin/courses').send(body)).body.data;
  assert.equal((await admin.post('/api/admin/courses').send(body)).status, 409);
  const pub = await api.get('/api/courses/fire-safety');
  assert.equal(pub.status, 200);
  assert.ok(!JSON.stringify(pub.body).includes('paid text'));
  await admin.delete(`/api/admin/courses/${course._id}`);
  assert.equal((await api.get('/api/courses/fire-safety')).status, 404);
  assert.equal((await admin.post(`/api/admin/courses/${course._id}/restore`)).status, 200);
});

test('students cannot use another student\'s enrollment; staff management is super admin only', async () => {
  const admin = await login('root@example.test');
  const course = await makeCourse();
  const { student } = await makeStudent('own@example.test');
  const { as: intruder } = await makeStudent('int@example.test');
  const e = (await admin.post(`/api/admin/students/${student._id}/enrollments`).send({ courseId: String(course._id), certificateTypes: [] })).body.data;
  assert.equal((await intruder.get(`/api/students/courses/${e._id}`)).status, 404);
  assert.equal((await intruder.put(`/api/students/courses/${e._id}/materials/${course.materials[0]._id}`).send({ done: true })).status, 404);
  assert.equal((await admin.post('/api/admin/staff').send({ name: 'New', email: 'new@example.test', permissions: ['leads.view'] })).status, 201);
  const root = await models.User.findOne({ role: 'super_admin' });
  assert.equal((await admin.put(`/api/admin/staff/${root._id}`).send({ isActive: false })).status, 403);
  assert.ok((await admin.get('/api/admin/audit-logs')).body.meta.total > 0);
  assert.equal((await admin.get(`/api/admin/students/${student._id}`)).status, 200);
});
