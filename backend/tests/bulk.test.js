import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
import { makeCourse, makePartner, models } from './helpers.js';

const HEAD = ['Student Name', 'Email', 'Phone', 'Course', 'Certificate Type'];
const book = (rows) => { const b = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(b, XLSX.utils.aoa_to_sheet([HEAD, ...rows]), 'S'); return XLSX.write(b, { type: 'buffer', bookType: 'xlsx' }); };
const send = (as, buffer, name) => as.post('/api/partners/upload-excel').attach('file', buffer, name);

test('5000 rows import in reasonable time', async () => {
  await makeCourse({ title: 'Safety', code: 'SAFE' });
  await models.Pricing.create({ name: 'Fee', kind: 'certificate_fee', valueType: 'flat', value: 100, effectiveFrom: new Date(0) });
  const { as } = await makePartner('one@example.test', 'One');
  const rows = Array.from({ length: 5000 }, (_, i) => [`Student ${i}`, `bulk${i}@example.test`, '', 'Safety', 'Completion']);
  const t = Date.now();
  const { upload } = (await send(as, book(rows), 'big.xlsx')).body.data;
  const res = await as.post(`/api/partners/uploads/${upload._id}/confirm`);
  assert.equal(res.status, 200, res.body.message);
  assert.equal(await models.Enrollment.countDocuments({ 'entitlements.upload': upload._id }), 5000);
  const ms = Date.now() - t;
  console.log(`5000 rows: ${ms} ms`);
  assert.ok(ms < 30_000);
  assert.equal((await send(as, book([...rows, ['X', 'x@example.test', '', 'Safety', 'Expert']]), 'big2.xlsx')).body.code, 'TOO_MANY_ROWS');
});
