import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeAdmin, makeCourse, makePartner, models } from './helpers.js';

const { calculate } = await import('../services/pricingService.js');
const C1 = 'c1'; const P1 = 'p1';
let seq = 0;
const rule = (kind, value, extra = {}) => { seq += 1; return { _id: `r${seq}`, version: 1, name: kind, kind, value, valueType: 'flat', course: null, partner: null, certificateType: null, minQuantity: 1, effectiveFrom: new Date(seq), ...extra }; };
const items = (n, extra = {}) => Array.from({ length: n }, () => ({ course: C1, courseTitle: 'C', certificateType: 'completion', chargeCourseFee: true, ...extra }));

test('fees, bulk discount, charges and tax add up in paise', () => {
  const q = calculate([rule('course_fee', 500), rule('certificate_fee', 99.99, { certificateType: 'completion' }), rule('per_student', 10), rule('discount', 10, { valueType: 'percent', minQuantity: 50 }), rule('bulk_upload_fee', 100), rule('service_charge', 1, { valueType: 'percent' }), rule('tax', 18, { valueType: 'percent' })], { partner: P1, items: items(50) });
  assert.equal(q.grossTotal, 50 * (50000 + 9999 + 1000));
  assert.equal(q.discountTotal, 304995);
  assert.equal(q.subtotal, 2744955);
  assert.equal(q.taxable, 2744955 + 10000 + 27450);
  assert.equal(q.total, q.taxable + Math.round(q.taxable * 0.18));
});
test('discount starts exactly at the minimum quantity', () => {
  const rules = [rule('certificate_fee', 100), rule('discount', 10, { valueType: 'percent', minQuantity: 50 })];
  assert.equal(calculate(rules, { partner: P1, items: items(49) }).discountTotal, 0);
  assert.equal(calculate(rules, { partner: P1, items: items(50) }).discountTotal, 50000);
});
test('partner price beats course price beats general price; other partners are ignored', () => {
  const rules = [rule('certificate_fee', 500), rule('certificate_fee', 450, { course: C1 }), rule('certificate_fee', 400, { partner: P1 }), rule('certificate_fee', 1, { partner: 'p2' })];
  assert.equal(calculate(rules, { partner: P1, items: items(1) }).total, 40000);
  assert.equal(calculate(rules, { partner: 'p3', items: items(1) }).total, 45000);
});
test('course fee is charged once; missing price is refused; explicit zero is allowed; discount never goes negative', () => {
  assert.equal(calculate([rule('course_fee', 500), rule('certificate_fee', 10)], { partner: P1, items: [...items(1), ...items(1, { certificateType: 'attendance', chargeCourseFee: false })] }).total, 52000);
  assert.throws(() => calculate([], { partner: P1, items: items(1) }), { code: 'PRICE_NOT_SET' });
  assert.equal(calculate([rule('certificate_fee', 0)], { partner: P1, items: items(3) }).total, 0);
  assert.equal(calculate([rule('certificate_fee', 10), rule('discount', 50)], { partner: P1, items: items(1) }).total, 0);
});
test('API: rule validation, history, dates and partner privacy', async () => {
  const admin = await makeAdmin();
  const course = await makeCourse();
  const { partner, as } = await makePartner('a@example.test', 'A');
  const { partner: other } = await makePartner('b@example.test', 'B');
  const add = (b) => admin.post('/api/admin/pricing').send(b);
  assert.equal((await add({ name: 'Bad tax', kind: 'tax', valueType: 'flat', value: 5 })).status, 422);
  assert.equal((await add({ name: 'x', kind: 'course_fee', valueType: 'flat', value: 1.234 })).status, 422);
  const { data } = (await add({ name: 'Fee', kind: 'course_fee', valueType: 'flat', value: 500, course: String(course._id) })).body;
  await add({ name: 'Other secret', kind: 'course_fee', valueType: 'flat', value: 1, partner: String(other._id) });
  await add({ name: 'Mine', kind: 'course_fee', valueType: 'flat', value: 300, partner: String(partner._id) });
  await add({ name: 'Future', kind: 'per_student', valueType: 'flat', value: 5, effectiveFrom: '2099-01-01' });
  assert.deepEqual((await as.get('/api/pricing')).body.data.map((r) => r.name).sort(), ['Fee', 'Mine']);
  await admin.put(`/api/admin/pricing/${data._id}`).send({ value: 600 });
  assert.deepEqual((await admin.get(`/api/admin/pricing/${data._id}/history`)).body.data.map((h) => h.snapshot.value), [600, 500]);
  assert.equal(await models.AuditLog.countDocuments({ entityType: 'Pricing', action: 'pricing.updated' }), 1);
});
