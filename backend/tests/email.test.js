import assert from 'node:assert/strict';
import net from 'node:net';
import { after, before, test } from 'node:test';
import nodemailer from 'nodemailer';
import { deliverQueued, useTransport } from '../services/emailService.js';
import { makeAdmin, makePartner, makeStudent, makeCourse, makeUser, models } from './helpers.js';

// A small mail server on this computer: the app talks real SMTP to it and nothing leaves the machine.
const inbox = [];
const server = net.createServer((socket) => {
  let buffer = ''; let mail = null; let to = [];
  const say = (line) => socket.write(`${line}\r\n`);
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    buffer += chunk;
    for (;;) {
      if (mail !== null) {
        const end = buffer.indexOf('\r\n.\r\n');
        if (end < 0) return;
        inbox.push({ to, raw: buffer.slice(0, end) }); buffer = buffer.slice(end + 5); mail = null; to = []; say('250 OK');
        continue;
      }
      const eol = buffer.indexOf('\r\n');
      if (eol < 0) return;
      const line = buffer.slice(0, eol); buffer = buffer.slice(eol + 2);
      if (/^RCPT TO:/i.test(line)) { const address = line.match(/<(.+?)>/)[1]; if (address.startsWith('refused')) say('550 No such mailbox'); else { to.push(address); say('250 OK'); } }
      else if (/^DATA/i.test(line)) { mail = ''; say('354 Go ahead'); }
      else if (/^QUIT/i.test(line)) { say('221 Bye'); socket.end(); }
      else say('250 OK');
    }
  });
  say('220 test');
});
let transport;
before(async () => {
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  transport = nodemailer.createTransport({ host: '127.0.0.1', port: server.address().port, ignoreTLS: true });
  useTransport(transport);
});
after(() => { useTransport(null); transport.close(); server.close(); });
const received = (address) => inbox.filter((m) => m.to.includes(address)).map((m) => m.raw.match(/^Subject: (.*(?:\r\n .*)*)/m)[1].replace(/\r\n /g, ' '));

test('refunds, leads, enrollments and certificates are emailed to their owner only', async () => {
  const admin = await makeAdmin();
  const { partner } = await makePartner('owner@example.test', 'Owner College');
  await makePartner('other@example.test', 'Other College');
  const snapshot = { currency: 'INR', groups: [], lines: [], charges: [], subtotal: 1000, total: 1000 };
  const order = await models.Payment.create({ orderRef: 'ORD-MAIL0001', partner: partner._id, purpose: 'partner_registration', amount: 1000, currency: 'INR', method: 'offline', status: 'successful', paidAt: new Date(), idempotencyKey: 'mail-1', pricingSnapshot: snapshot });
  assert.equal((await admin.post(`/api/admin/payments/${order._id}/refund`).send({ amount: 400, reason: 'Request' })).status, 200);

  const staff = await makeUser('admin', 'sam@example.test', { name: 'Sam', permissions: ['leads.manage'] });
  const lead = await models.Lead.create({ name: 'Asha', email: 'asha@example.test', source: 'Contact form', enquiryType: 'contact' });
  await admin.put(`/api/admin/leads/${lead._id}`).send({ assignedTo: String(staff._id) });
  await admin.put(`/api/admin/leads/${lead._id}`).send({ priority: 'high' });

  const { student } = await makeStudent('learner@example.test');
  await makeStudent('classmate@example.test');
  const course = await makeCourse();
  const made = await admin.post(`/api/admin/students/${student._id}/enrollments`).send({ courseId: String(course._id), certificateTypes: ['attendance'] });
  assert.equal(made.status, 201);
  const enrollment = await models.Enrollment.findOne({ student: student._id });
  assert.equal((await admin.put(`/api/admin/enrollments/${enrollment._id}`).send({ sessionsAttended: 10 })).status, 200);

  await deliverQueued();
  assert.equal(received('owner@example.test').length, 1);
  assert.match(received('owner@example.test')[0], /ORD-MAIL0001/);
  assert.deepEqual(received('sam@example.test'), ['Lead assigned to you: Asha']);
  assert.equal(received('learner@example.test').length, 2, 'enrolled, then certificate issued');
  for (const address of ['other@example.test', 'classmate@example.test']) assert.deepEqual(received(address), []);
  assert.ok(inbox.every((m) => m.to.length === 1), 'no one sees another person\'s address');
  assert.equal(await models.Notification.countDocuments({ status: { $ne: 'sent' } }), 0);
});

test('a refused address is retried later and does not hold up the others', async () => {
  const { queueEmails } = await import('../services/emailService.js');
  await queueEmails(['refused@example.test', 'fine@example.test'].map((to) => ({ to, template: 'leadAck', data: { name: 'A' } })));
  await deliverQueued();
  assert.equal(received('fine@example.test').length, 1);
  const refused = await models.Notification.findOne({ to: 'refused@example.test' });
  assert.equal(refused.status, 'queued');
  assert.ok(refused.nextAttemptAt > new Date() && refused.lastError);
});
