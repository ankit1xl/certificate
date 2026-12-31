import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
import { capture, login, makeAdmin, makeCourse, makePartner, models, razorpay, sendWebhook, sign } from './helpers.js';

const HEAD = ['Student Name', 'Email', 'Phone', 'Course', 'Certificate Type'];
const book = (rows, bookType = 'xlsx') => { const b = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(b, XLSX.utils.aoa_to_sheet([HEAD, ...rows]), 'S'); return XLSX.write(b, { type: 'buffer', bookType }); };
const send = (as, buffer, name = 'students.xlsx') => as.post('/api/partners/upload-excel').attach('file', buffer, name);
const price = (name, kind, value, extra = {}) => models.Pricing.create({ name, kind, valueType: 'flat', value, effectiveFrom: new Date(0), ...extra });
let course; let admin; let one; let two;

test('setup', async () => {
  admin = await makeAdmin();
  course = await makeCourse({ title: 'Safety', code: 'SAFE' });
  one = await makePartner('one@example.test', 'One');
  two = await makePartner('two@example.test', 'Two');
});

test('preview reports each bad row and writes nothing', async () => {
  const res = await send(one.as, book([
    ['Good One', 'g1@example.test', '9876543210', 'Safety', 'Completion'],
    ['', 'bad', '12', 'Nope', 'Gold'],
    ['Good One', 'G1@example.test', '9876543210', 'safe', 'completion certificate'],
    ['Thief', 'root@example.test', '', 'SAFE', 'Expert'],
  ]));
  assert.equal(res.status, 201);
  const { upload, pricingProblem } = res.body.data;
  assert.deepEqual([upload.validRows, upload.invalidRows], [1, 3]);
  assert.equal(upload.rows[1].problems.length, 5);
  assert.deepEqual(upload.rows[2].problems, ['Duplicate of row 2']);
  assert.deepEqual(upload.rows[3].problems, ['This email cannot be used for a student']);
  assert.match(pricingProblem, /No price is set/);
  assert.equal(await models.Student.countDocuments(), 0);
  assert.equal((await one.as.post(`/api/partners/uploads/${upload._id}/confirm`)).body.code, 'PRICE_NOT_SET');
  assert.equal(await models.Student.countDocuments(), 0);
  assert.equal((await one.as.get(`/api/partners/uploads/${upload._id}/errors`)).status, 200);
  assert.equal((await two.as.get(`/api/partners/uploads/${upload._id}`)).status, 404, 'other partner');
});

test('file checks: type, content, columns; csv and xls work', async () => {
  await price('Fee', 'certificate_fee', 100);
  await price('GST', 'tax', 18, { valueType: 'percent' });
  assert.equal((await send(one.as, Buffer.from('x'), 'a.exe')).status, 415);
  assert.equal((await send(one.as, Buffer.from('not a zip'), 'a.xlsx')).status, 415);
  assert.equal((await send(one.as, Buffer.from('Name,Email\nA,b@c.de'), 'a.csv')).body.code, 'MISSING_COLUMNS');
  const legacy = await send(one.as, Buffer.from(`${HEAD.join(',')}\nJosé P,j@example.test,,SAFE,Expert\n`, 'latin1'), 'old.csv');
  assert.equal(legacy.body.data.upload.rows[0].name, 'José P', 'older Excel encoding');
  // The error report writes '+91… so that Excel does not calculate with it. That file has to work when it comes back.
  const returned = await send(one.as, book([['Plus Phone', 'plus@example.test', "'+919876543210", 'SAFE', 'Expert']]), 'returned.xlsx');
  assert.deepEqual([returned.body.data.upload.rows[0].phone, returned.body.data.upload.rows[0].valid], ['+919876543210', true]);
  for (const type of ['csv', 'xls']) {
    const res = await send(one.as, type === 'csv' ? Buffer.from(`${HEAD.join(',')}\nZoë K,z@example.test,,SAFE,Expert\n`) : book([['Zoë K', 'z@example.test', '', 'SAFE', 'Expert']], 'biff8'), `a.${type}`);
    assert.equal(res.body.data?.upload.validRows, 1, `${type}: ${res.body.message}`);
    assert.equal(res.body.data.upload.rows[0].name, 'Zoë K', type);
  }
});

let order;
test('confirm creates pending enrollments, a price snapshot and no certificates', async () => {
  const file = book([['Ana', 'ana@example.test', '', 'Safety', 'Completion'], ['Ben', 'ben@example.test', '', 'Safety', 'Completion']]);
  const { upload, quote } = (await send(one.as, file)).body.data;
  assert.equal(quote.total, 23600);
  const [a, b] = await Promise.all([1, 2].map(() => one.as.post(`/api/partners/uploads/${upload._id}/confirm`)));
  assert.deepEqual([a.status, b.status].sort(), [200, 409], 'double click imports once');
  order = (a.status === 200 ? a : b).body.data;
  assert.equal(order.amount, 23600);
  assert.equal((await send(one.as, file)).body.code, 'DUPLICATE_UPLOAD');
  assert.equal(await models.Enrollment.countDocuments({ status: 'pending_payment' }), 2);
  const e = await models.Enrollment.findOne();
  assert.match((await admin.put(`/api/admin/enrollments/${e._id}`).send({ markComplete: true })).body.message, /not active/);
  assert.equal(await models.Certificate.countDocuments(), 0);
  await models.Pricing.updateMany({ kind: 'certificate_fee' }, { value: 9999 });
  assert.equal((await one.as.get(`/api/partners/payments/${order._id}`)).body.data.pricingSnapshot.total, 23600, 'old order keeps its price');
  assert.equal((await two.as.get(`/api/partners/payments/${order._id}`)).status, 404);
  assert.equal((await two.as.post(`/api/partners/payments/${order._id}/checkout`)).status, 404);
});

test('payment is accepted only with a valid signature and matching amount', async () => {
  const { orderId, amount } = (await one.as.post(`/api/partners/payments/${order._id}/checkout`)).body.data;
  assert.equal(amount, 23600);
  assert.equal((await one.as.post(`/api/partners/payments/${order._id}/checkout`)).body.data.orderId, orderId, 'same order reused');
  const verify = (p, signature) => one.as.post(`/api/partners/payments/${order._id}/verify`).send({ razorpay_order_id: orderId, razorpay_payment_id: p.id, razorpay_signature: signature ?? sign(`${orderId}|${p.id}`, 'rzp_secret') });
  const short = capture(orderId, { amount: 100 });
  assert.equal((await verify(short, 'forged')).body.code, 'BAD_SIGNATURE');
  assert.equal((await verify(short)).body.code, 'PAYMENT_MISMATCH');
  assert.equal((await models.Payment.findById(order._id)).status, 'initiated');
  assert.equal((await sendWebhook('payment.captured', { payment: { entity: capture(orderId) } }, { secret: 'wrong' })).status, 400);

  // browser confirmation and webhook arrive together
  const paid = capture(orderId);
  const [v, w] = await Promise.all([verify(paid), sendWebhook('payment.captured', { payment: { entity: paid } }, { eventId: 'evt_1' })]);
  assert.deepEqual([v.status, w.status], [200, 200]);
  assert.equal((await sendWebhook('payment.captured', { payment: { entity: paid } }, { eventId: 'evt_1' })).body.data.result, 'duplicate');
  assert.equal((await models.Payment.findById(order._id)).status, 'successful');
  assert.equal(await models.AuditLog.countDocuments({ action: 'payment.successful' }), 1);
  assert.equal(await models.Notification.countDocuments({ template: 'paymentSuccess' }), 1);
  assert.equal(await models.Enrollment.countDocuments({ status: 'active' }), 2);
  assert.equal(await models.Certificate.countDocuments(), 0, 'payment alone does not earn a certificate');
});

test('certificate after completion is visible only to the right partner', async () => {
  const e = await models.Enrollment.findOne({ status: 'active' });
  await admin.put(`/api/admin/enrollments/${e._id}`).send({ markComplete: true });
  assert.equal((await one.as.get('/api/partners/certificates')).body.meta.total, 1);
  assert.equal((await two.as.get('/api/partners/certificates')).body.meta.total, 0);
  assert.equal((await two.as.get(`/api/partners/certificates?partner=${one.partner._id}`)).body.meta.total, 0, 'filter cannot widen the scope');
  assert.equal((await two.as.get('/api/partners/students')).body.meta.total, 0);
  const zip = await one.as.get('/api/partners/certificates/download-all').buffer(true).parse((r, cb) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); });
  assert.equal(zip.body.subarray(0, 2).toString(), 'PK');
});

test('refunds: partial, over-limit, full', async () => {
  const refund = (amount) => admin.post(`/api/admin/payments/${order._id}/refund`).send({ amount, reason: 'Request' });
  assert.equal((await refund(10000)).body.data.status, 'partially_refunded');
  assert.equal((await refund(20000)).status, 422);
  const r = razorpay.refunds[0];
  await sendWebhook('refund.processed', { refund: { entity: r } });
  assert.equal((await models.Payment.findById(order._id)).refundedAmount, 10000, 'our own refund is not counted twice');
  assert.equal((await refund(13600)).body.data.status, 'refunded');
  assert.equal(await models.Enrollment.countDocuments({ status: 'cancelled' }), 2);
});

test('cancelling an unpaid order removes only what its import created', async () => {
  const before = await models.Student.countDocuments();
  const file = book([['Cy', 'cy@example.test', '', 'Safety', 'Expert']]);
  const first = (await send(two.as, file)).body.data.upload;
  const pay = (await two.as.post(`/api/partners/uploads/${first._id}/confirm`)).body.data;
  assert.equal(await models.Student.countDocuments(), before + 1);
  assert.equal((await one.as.post(`/api/partners/payments/${pay._id}/cancel`)).status, 404);
  assert.equal((await two.as.post(`/api/partners/payments/${pay._id}/cancel`)).status, 200);
  assert.equal(await models.Student.countDocuments(), before);
  const again = (await send(two.as, file)).body.data.upload;
  const second = (await two.as.post(`/api/partners/uploads/${again._id}/confirm`)).body.data;
  const paid = await admin.post(`/api/admin/payments/${second._id}/offline`).send({ reference: 'NEFT 123' });
  assert.deepEqual([paid.body.data.status, paid.body.data.method], ['successful', 'offline']);
  assert.equal((await models.User.findOne({ email: 'cy@example.test' })).invitedAt instanceof Date, true);
});

test('registration fee blocks imports until paid', async () => {
  await price('Joining fee', 'partner_registration', 1000);
  const { partner } = await makePartner('three@example.test', 'Three');
  await models.Partner.updateOne({ _id: partner._id }, { status: 'pending' });
  await admin.post(`/api/admin/partners/${partner._id}/status`).send({ status: 'active' });
  const as = await login('three@example.test');
  const { upload } = (await send(as, book([['Di', 'di@example.test', '', 'Safety', 'Expert']]))).body.data;
  assert.equal((await as.post(`/api/partners/uploads/${upload._id}/confirm`)).body.code, 'REGISTRATION_FEE_DUE');
  const fee = await models.Payment.findOne({ partner: partner._id });
  assert.equal(fee.amount, 118000);
  await admin.post(`/api/admin/payments/${fee._id}/offline`).send({ reference: 'cash' });
  assert.equal((await as.post(`/api/partners/uploads/${upload._id}/confirm`)).status, 200);
});
