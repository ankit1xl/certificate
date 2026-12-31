import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateRange } from '../utils/query.js';
import { makeAdmin, makePartner, models } from './helpers.js';

test('a chosen day runs from midnight to midnight in India', () => {
  const { $gte, $lte } = dateRange('2026-03-10', '2026-03-10');
  assert.equal($gte.toISOString(), '2026-03-09T18:30:00.000Z');
  assert.equal($lte.toISOString(), '2026-03-10T18:29:59.999Z');
  assert.equal(dateRange('', ''), undefined);
});

test('monthly growth keeps only the chosen month', async () => {
  const admin = await makeAdmin();
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7);
  const res = await admin.get(`/api/admin/reports/growth?from=${month}-01&to=${month}-28`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.rows.map((r) => r.month), [month]);
});

test('partners never receive the internal review note on a payment', async () => {
  const { partner, as } = await makePartner('notes@example.test', 'Notes College');
  const note = 'Internal: check the amount';
  const payment = await models.Payment.create({ orderRef: 'ORD-NOTE0001', partner: partner._id, purpose: 'partner_registration', amount: 100, currency: 'INR', method: 'offline', status: 'pending', needsReview: note, idempotencyKey: 'note-1', pricingSnapshot: { currency: 'INR', groups: [], lines: [], subtotal: 100, total: 100 } });
  for (const url of ['/api/partners/payments', `/api/partners/payments/${payment._id}`]) {
    const res = await as.get(url);
    assert.equal(res.status, 200, url);
    assert.ok(!JSON.stringify(res.body).includes(note), url);
  }
});
