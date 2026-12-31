import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, login, makeAdmin, makeCourse, makePartner, makeStudent, models } from './helpers.js';

const assign = (admin, student, course, certificateTypes) => admin.post(`/api/admin/students/${student._id}/enrollments`).send({ courseId: String(course._id), certificateTypes });

test('full journey: attendance, completion and expert certificates', async () => {
  const admin = await makeAdmin();
  const { student, as } = await makeStudent('asha@example.test');
  const course = await makeCourse();
  const enrollment = (await assign(admin, student, course, ['attendance', 'completion', 'expert'])).body.data;
  const types = async () => (await as.get('/api/students/certificates')).body.data.map((c) => c.type).sort();
  assert.deepEqual(await types(), [], 'nothing on enrollment alone');
  assert.equal((await admin.post('/api/certificates/generate').send({ enrollmentId: enrollment._id, type: 'completion' })).body.code, 'NOT_ELIGIBLE');

  await admin.put(`/api/admin/enrollments/${enrollment._id}`).send({ sessionsAttended: 7 });
  assert.deepEqual(await types(), [], '70% is under the 75% threshold');
  await admin.put(`/api/admin/enrollments/${enrollment._id}`).send({ sessionsAttended: 8 });
  assert.deepEqual(await types(), ['attendance']);

  for (const m of course.materials) assert.equal((await as.put(`/api/students/courses/${enrollment._id}/materials/${m._id}`).send({ done: true })).status, 200);
  assert.deepEqual(await types(), ['attendance', 'completion']);

  // expert exam
  const exam = (await admin.post('/api/admin/exams').send({ course: String(course._id), title: 'Expert', passingPercent: 60, questionCount: 2, durationMinutes: 10, maxAttempts: 2 })).body.data;
  assert.equal((await admin.put(`/api/admin/exams/${exam._id}`).send({ isPublished: true })).status, 422, 'no questions yet');
  for (const text of ['Q1', 'Q2']) await admin.post(`/api/admin/exams/${exam._id}/questions`).send({ text, options: ['right', 'wrong'], correctIndex: 0 });
  assert.equal((await admin.put(`/api/admin/exams/${exam._id}`).send({ isPublished: true })).status, 200);
  await models.Course.updateOne({ _id: course._id }, { 'eligibility.expert.exam': exam._id });

  const [s1, s2] = await Promise.all([as.post(`/api/students/exams/${exam._id}/start`), as.post(`/api/students/exams/${exam._id}/start`)]);
  assert.equal(s1.body.data._id, s2.body.data._id, 'double click opens one attempt');
  assert.ok(!JSON.stringify(s1.body).includes('correctIndex'), 'answers stay on the server');
  const answer = async (attempt, index) => { for (const q of attempt.questions) assert.equal((await as.put(`/api/students/attempts/${attempt._id}/answer`).send({ questionId: q._id, selectedIndex: index })).status, 200); };
  await answer(s1.body.data, 1);
  assert.equal((await as.post(`/api/students/attempts/${s1.body.data._id}/submit`)).body.data.passed, false);
  assert.deepEqual(await types(), ['attendance', 'completion']);

  // second attempt runs out of time: saved answers are graded automatically
  const second = (await as.post(`/api/students/exams/${exam._id}/start`)).body.data;
  await answer(second, 0);
  await models.ExamAttempt.updateOne({ _id: second._id }, { expiresAt: new Date(Date.now() - 60_000) });
  assert.equal((await as.put(`/api/students/attempts/${second._id}/answer`).send({ questionId: second.questions[0]._id, selectedIndex: 1 })).status, 409);
  const graded = (await as.get(`/api/students/attempts/${second._id}`)).body.data;
  assert.deepEqual([graded.status, graded.percentage, graded.passed], ['auto_submitted', 100, true]);
  assert.deepEqual(await types(), ['attendance', 'completion', 'expert']);
  assert.equal((await as.post(`/api/students/exams/${exam._id}/start`)).body.code, 'NO_ATTEMPTS_LEFT');
  assert.equal(await models.Notification.countDocuments({ template: 'certificateIssued' }), 3);
});

test('PDF is one A4 landscape page and only its owner or staff can open it', async () => {
  const cert = await models.Certificate.findOne({ type: 'expert' });
  assert.match(cert.certificateId, /^CERT-\d{4}-[0-9A-HJKMNP-TV-Z]{8}$/);
  const url = `/api/certificates/${cert._id}/download`;
  const owner = await login('asha@example.test');
  const pdf = await owner.get(url).buffer(true).parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
  const raw = pdf.body.toString('latin1');
  assert.equal(raw.slice(0, 5), '%PDF-');
  assert.match(raw, /MediaBox \[0 0 841\.89 595\.28\]/);
  assert.equal(raw.match(/\/Type \/Page\b/g).length, 1);
  const { as: other } = await makeStudent('other@example.test', 'Other');
  const { as: partner } = await makePartner('px@example.test', 'PX');
  assert.equal((await other.get(url)).status, 404);
  assert.equal((await partner.get(url)).status, 404);
  assert.equal((await api.get(url)).status, 401);
});

test('public verification shows the minimum and is logged', async () => {
  const cert = await models.Certificate.findOne({ type: 'completion' });
  const ok = (await api.get(`/api/certificates/verify/${cert.certificateId.toLowerCase()}`)).body.data;
  assert.deepEqual(Object.keys(ok).sort(), ['certificateId', 'courseName', 'issueDate', 'organizationName', 'status', 'studentName', 'type']);
  assert.equal(ok.status, 'valid');
  assert.equal((await api.get('/api/certificates/verify/CERT-2026-NOPE0000')).body.data.status, 'invalid');
  assert.equal(await models.VerificationLog.countDocuments(), 2);
});

test('revoke and reissue', async () => {
  const admin = await login('root@example.test');
  const cert = await models.Certificate.findOne({ type: 'completion' });
  await admin.post(`/api/certificates/${cert._id}/revoke`).send({ reason: 'Name typo' });
  const revoked = (await api.get(`/api/certificates/verify/${cert.certificateId}`)).body.data;
  assert.equal(revoked.status, 'revoked');
  assert.ok(!('studentName' in revoked) && !('revokedReason' in revoked));
  await admin.put(`/api/admin/enrollments/${cert.enrollment}`).send({ sessionsAttended: 9 });
  assert.equal(await models.Certificate.countDocuments({ type: 'completion' }), 1, 'a revoked certificate is not silently re-created');
  const results = await Promise.all([1, 2].map(() => admin.post(`/api/certificates/${cert._id}/reissue`).send({ reason: 'Fixed' })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409], 'double click reissues once');
  assert.equal(await models.Certificate.countDocuments({ type: 'completion', isCurrent: true, status: 'valid' }), 1);
  assert.ok(await models.AuditLog.exists({ action: 'certificate.reissued' }));
});

test('simultaneous triggers create one certificate', async () => {
  const { issueEligible } = await import('../services/certificateService.js');
  const { student } = await makeStudent('race@example.test');
  const course = await makeCourse();
  const e = await models.Enrollment.create({ student: student._id, course: course._id, source: 'admin', status: 'completed', entitlements: [{ certificateType: 'completion', status: 'active' }] });
  await Promise.all(Array.from({ length: 8 }, () => issueEligible(e._id)));
  assert.equal(await models.Certificate.countDocuments({ student: student._id }), 1);
});

test('templates: preview, colour validation, image checks and LinkedIn links', async () => {
  const admin = await login('root@example.test');
  const list = (await admin.get('/api/admin/certificate-templates')).body.data;
  assert.equal(list.length, 3);
  const { layout, title, preamble, body, primaryColor, accentColor } = list[0];
  const form = { layout, title, preamble, body, primaryColor, accentColor };
  assert.equal((await admin.post(`/api/admin/certificate-templates/${list[0].type}/preview`).send(form)).headers['content-type'], 'application/pdf');
  assert.equal((await admin.put(`/api/admin/certificate-templates/${list[0].type}`).send({ ...form, primaryColor: 'red' })).status, 422);
  assert.equal((await admin.post('/api/admin/settings/logo').attach('file', Buffer.from('<svg/>'), 'logo.png')).status, 415);
  const owner = await login('asha@example.test');
  const [c] = (await owner.get('/api/students/certificates')).body.data;
  assert.ok(c.linkedInShareUrl.startsWith('https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fcerts.example.test%2Fverify%2FCERT-'));
  assert.ok(!decodeURIComponent(c.linkedInProfileUrl).includes('Asha'));
});

test('own design: places, checks, background, and issued certificates keep their look', async () => {
  const admin = await login('root@example.test'); const url = '/api/admin/certificate-templates/completion';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const load = async () => (await admin.get('/api/admin/certificate-templates')).body.data.find((t) => t.type === 'completion');
  const first = await load();
  assert.ok(first.standard.qr.w === 88 && first.required.includes('qr') && !('signatureKey' in first) && !('backgroundKey' in first));
  const pick = ({ layout, title, preamble, body, primaryColor, accentColor }) => ({ layout, title, preamble, body, primaryColor, accentColor });
  const save = (more) => admin.put(url).send({ ...pick(first), ...more });
  for (const elements of [{ qr: { hidden: true } }, { studentName: { hidden: true } }, { qr: { w: 30 } }, { qr: { y: 560 } }, { title: { x: 700 } }, { title: { size: 2 } }, { title: { color: 'red' } }, { nothing: { x: 1 } }, { title: { url: 'x' } }]) assert.equal((await save({ elements })).status, 422, JSON.stringify(elements));
  assert.equal((await save({ layout: 'own' })).body.code, 'NO_BACKGROUND');
  for (const layout of ['classic', 'modern', 'ornate', 'slim', 'band', 'hills', 'plain']) assert.equal((await admin.post(`${url}/preview`).send({ ...pick(first), layout })).status, 200, layout);

  const elements = { title: { x: 60, y: 90, w: 400, size: 30, align: 'left', font: 'sans', italic: true, color: '#aa0000' }, organization: { hidden: true } };
  assert.equal((await save({ layout: 'slim', elements, extra: 'Licence {{certificateId}}', paperColor: '#fffaf0' })).status, 200);
  assert.deepEqual((await load()).elements, elements);
  assert.equal((await admin.post(`${url}/background`).attach('file', Buffer.from('nope'), 'b.png')).status, 415);
  assert.equal((await admin.post(`${url}/background`).attach('file', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(60)]), 'b.png')).status, 415);
  assert.equal((await admin.post(`${url}/background`).attach('file', png, 'b.png')).status, 200);
  assert.ok((await load()).hasBackground && (await load()).layout === 'slim');
  assert.equal((await save({ layout: 'own' })).status, 200);

  const { buildPdf, issueCertificate } = await import('../services/certificateService.js');
  const { default: Design } = await import('../models/CertificateDesign.js');
  const issue = async (email) => {
    const { student } = await makeStudent(email); const course = await makeCourse();
    const e = await models.Enrollment.create({ student: student._id, course: course._id, source: 'admin', status: 'completed', entitlements: [{ certificateType: 'completion', status: 'active' }], progressPercent: 100, attendancePercent: 100 });
    return (await issueCertificate(e._id, 'completion')).certificate;
  };
  const [one, two] = [await issue('design1@example.test'), await issue('design2@example.test')];
  assert.equal(String(one.design), String(two.design)); // one look is kept once
  const kept = await Design.findById(one.design).lean();
  const { readFile } = await import('../services/storageService.js');
  assert.equal((await admin.post(`${url}/background`).attach('file', png, 'c.png')).status, 200);
  assert.ok(await readFile(kept.data.backgroundKey)); // still needed by the certificates above
  assert.equal((await save({ title: 'Another Title', elements: {} })).status, 200);
  const redrawn = (await buildPdf(await models.Certificate.findById(one._id))).toString('latin1');
  assert.ok(redrawn.includes(first.title) && !redrawn.includes('Another Title'));
  const third = await issue('design3@example.test');
  assert.notEqual(String(third.design), String(one.design));
  await save({ elements: {}, extra: '', paperColor: '#ffffff' });
});

test('names in Indian scripts and very long names stay on one page with the right font', async () => {
  const { renderCertificate } = await import('../services/pdfService.js');
  const { default: templates } = await import('../templates/certificates/defaults.js');
  const template = templates.find((t) => t.type === 'completion');
  const make = async (studentName, courseName) => (await renderCertificate({ certificateId: 'CERT-2026-TEST0000', studentName, courseName, organizationName: 'संस्था Org', issueDate: new Date() }, template)).toString('latin1');
  const hindi = await make('अनन्या क्षेत्री', 'सुरक्षा Safety');
  assert.match(hindi, /NotoSerifDevanagari/);
  assert.match(await make('Łukasz Žižek', 'Safety'), /DejaVuSerif/);
  for (const pdf of [hindi, await make('A'.repeat(120), 'Course '.repeat(28))]) assert.equal(pdf.match(/\/Type \/Page\b/g).length, 1);
});

test('starting an exam many times at once opens one attempt, even when only one is allowed', async () => {
  const { startExam } = await import('../services/examService.js');
  for (let i = 0; i < 5; i += 1) {
    const { student } = await makeStudent(`race${i}@example.test`);
    const course = await makeCourse();
    await models.Enrollment.create({ student: student._id, course: course._id, source: 'admin', status: 'active', entitlements: [{ certificateType: 'expert', status: 'active' }], progressPercent: 100, attendancePercent: 100 });
    const exam = await models.Exam.create({ title: `Race ${i}`, course: course._id, durationMinutes: 10, passingPercent: 50, questionCount: 1, maxAttempts: 1, isPublished: true });
    await models.Question.create({ exam: exam._id, text: 'Q', options: ['a', 'b'], correctIndex: 0, marks: 1 });
    const opened = await Promise.all(Array.from({ length: 8 }, () => startExam(student._id, exam._id)));
    assert.equal(new Set(opened.map((a) => String(a._id))).size, 1);
    assert.equal(await models.ExamAttempt.countDocuments({ exam: exam._id }), 1);
  }
});

test('browser icon and logo sizes', async () => {
  const admin = await login('root@example.test');
  const { api } = await import('./helpers.js');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  assert.equal((await api.get('/api/favicon')).status, 404);
  assert.equal((await api.post('/api/admin/settings/favicon').attach('file', png, 'i.png')).status, 401);
  assert.equal((await admin.post('/api/admin/settings/favicon').attach('file', Buffer.from('<svg/>'), 'i.ico')).status, 415);
  assert.equal((await admin.post('/api/admin/settings/favicon').attach('file', Buffer.from('<svg/>'), 'i.svg')).status, 415);
  assert.equal((await admin.post('/api/admin/settings/favicon').attach('file', png, 'i.png')).status, 200);
  const first = (await api.get('/api/settings')).body.data;
  assert.equal((await api.get(`/api/favicon?v=${first.faviconVersion}`)).headers['content-type'], 'image/png');
  assert.equal((await admin.post('/api/admin/settings/favicon').attach('file', Buffer.from([0, 0, 1, 0, 1, 0]), 'i.ico')).status, 200);
  const second = (await api.get('/api/settings')).body.data;
  assert.notEqual(second.faviconVersion, first.faviconVersion);
  assert.equal((await api.get('/api/favicon')).headers['content-type'], 'image/x-icon');

  assert.equal(second.logoScale, 100);
  for (const bad of [{ logoScale: 49 }, { logoScale: 151 }, { certificateLogoScale: 141 }]) assert.equal((await admin.put('/api/admin/settings').send(bad)).status, 422);
  assert.equal((await admin.put('/api/admin/settings').send({ logoScale: 150, certificateLogoScale: 140 })).status, 200);
  assert.equal((await api.get('/api/settings')).body.data.logoScale, 150);
  const stored = (await admin.get('/api/admin/settings')).body.data;
  assert.equal(stored.certificateLogoScale, 140);
  assert.ok(!('faviconKey' in stored) && !('logoKey' in stored));
});
