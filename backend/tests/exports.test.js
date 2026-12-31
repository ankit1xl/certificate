// featureos:export-anywhere@1.0.1
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { parquetMetadata, parquetReadObjects } from 'hyparquet';
import zlib from 'node:zlib';
import { login, makeAdmin, makeCourse, makePartner, makeStudent, makeUser, models } from './helpers.js';

const { default: ExportJob } = await import('../models/ExportJob.js');
const { handoff } = await import('../services/export/index.js');
const { buildFile } = await import('../services/export/formats.js');
const { readZip } = await import('../services/export/zipFile.js');
const { default: jobs } = await import('../services/jobs/exports.js');
const { renderEmail } = await import('../templates/emails/index.js');
const { saveFile, readFile } = await import('../services/storageService.js');

const binary = (res, done) => { const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => done(null, Buffer.concat(parts))); };
const TODAY = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const COLUMNS = ['name', 'email', 'phone', 'address', 'source', 'status', 'createdAt'];
const body = (extra = {}) => ({ source: 'admin-students', scope: 'filtered', format: 'csv', columns: COLUMNS, query: { sort: 'email:asc' }, ids: [], options: {}, ...extra });
const send = (as, extra) => as.post('/api/exports').send(body(extra)).buffer(true).parse(binary);
const message = (res) => JSON.parse(res.body.toString());
const nameOf = (res) => /filename="(.+)"/.exec(res.headers['content-disposition'])[1];
const text = (res) => { assert.equal(res.status, 200, res.body.toString()); return new TextDecoder().decode(res.body); };
async function file(as, extra) { const res = await send(as, extra); assert.equal(res.status, 200, res.body.toString()); return res.body; }
const preview = async (as, extra) => { const res = await as.post('/api/exports/preview').send(body(extra)); assert.equal(res.status, 200, res.body.message); return res.body.data; };

/** A strict RFC 4180 reader, so a quoting mistake shows up as a wrong value. */
function parseCsv(source, mark = ',') {
  const rows = [['']]; let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) { if (c !== '"') rows.at(-1)[rows.at(-1).length - 1] += c; else if (source[i + 1] === '"') { rows.at(-1)[rows.at(-1).length - 1] += '"'; i += 1; } else quoted = false; } else if (c === '"') quoted = true;
    else if (c === mark) rows.at(-1).push('');
    else if (c === '\r' && source[i + 1] === '\n') { i += 1; if (i < source.length - 1) rows.push(['']); } else { assert.ok(c !== '\n', 'a bare line feed outside quotes'); rows.at(-1)[rows.at(-1).length - 1] += c; }
  }
  return rows;
}
const PEOPLE = [
  { name: 'José Fernández', email: 'a@example.test', phone: '0012345678', address: 'Line one\nLine "two", end', source: 'admin' },
  { name: 'अनन्या शर्मा', email: 'b@example.test', phone: '', address: 'a | b `c` \\ *d*', source: 'partner' },
  { name: '=1+1', email: 'c@example.test', phone: '+91 98765 43210', address: '<b>&amp;</b>', source: 'admin' },
  { name: "Zoë O'Neil", email: 'd@example.test', address: '  spaced  ', source: 'self', isActive: false },
];
const AT = new Date('2026-03-04T20:15:09.000Z'); // 5 March, 01:45 in India
let root; let one; let two; let people; let pays;

test('setup', async () => {
  root = await makeAdmin();
  one = await makePartner('one@example.test', 'One'); two = await makePartner('two@example.test', 'Two');
  people = [];
  for (const p of PEOPLE) { const u = await makeUser('student', p.email); people.push(await models.Student.create({ user: u._id, createdAt: AT, ...p })); }
  const pay = (partner, i, extra) => models.Payment.create({ orderRef: `ORD-${i}`, partner, purpose: 'student_upload', upload: `64b000000000000000000${String(i).padStart(3, '0')}`, amount: 0, pricingSnapshot: {}, status: 'pending', ...extra });
  pays = [
    await pay(one.partner._id, 1, { amount: 41999, status: 'successful', paidAt: AT, method: 'offline' }), await pay(one.partner._id, 2, { amount: 12345678905, status: 'failed' }),
    await pay(two.partner._id, 3, { amount: 500, status: 'successful', paidAt: AT, method: 'offline' }),
  ];
});
const PAY = { source: 'admin-payments', columns: ['orderRef', 'amount', 'status', 'paidAt', 'createdAt'], query: { sort: 'orderRef:asc' } };

test('csv: quoting, encoding, injection, leading zeros, blanks, order', async () => {
  const res = await send(root);
  assert.equal(nameOf(res), `admin-students-${TODAY}.csv`);
  assert.deepEqual([...res.body.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const rows = parseCsv(text(res));
  assert.deepEqual(rows[0], ['Name', 'Email', 'Phone', 'Address', 'Source', 'Status', 'Added']);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows[1], ['José Fernández', 'a@example.test', '0012345678', 'Line one\nLine "two", end', 'Added by staff', 'Active', '2026-03-05']);
  assert.equal(rows[2][0], 'अनन्या शर्मा');
  assert.equal(rows[2][2], '', 'blank stays blank');
  assert.deepEqual(rows[3].slice(0, 3), ["'=1+1", 'c@example.test', "'+91 98765 43210"], 'formulas are neutralised');
  assert.equal(rows[4][3], PEOPLE[3].address.trim(), 'the model trims, the export does not');
  const again = await send(root);
  assert.ok(again.body.equals(res.body), 'the same data gives the same bytes');

  const turned = parseCsv(text(await send(root, { columns: ['createdAt', 'name'], options: { delimiter: 'semicolon', encoding: 'utf-8', dateFormat: 'dmy' } })), ';');
  assert.deepEqual(turned.slice(0, 2), [['Added', 'Name'], ['05/03/2026', 'José Fernández']], 'columns follow the request, not the source');
  const tsv = await send(root, { format: 'tsv', options: { encoding: 'utf-8' } });
  assert.equal(parseCsv(text(tsv), '\t')[1][3], PEOPLE[0].address);
  assert.notEqual(tsv.body[0], 0xef);

  const hindi = await send(root, { options: { encoding: 'windows-1252' } });
  assert.deepEqual([hindi.status, message(hindi).code], [422, 'ENCODING'], 'a character that does not fit is refused, not replaced');
  const western = await file(root, { scope: 'selected', ids: [people[0]._id, people[3]._id], options: { encoding: 'windows-1252' } });
  assert.match(new TextDecoder('windows-1252').decode(western), /José[^]*Zoë/);
  assert.ok(western.includes(Buffer.from([0x4a, 0x6f, 0x73, 0xe9])));
});

test('csv: money is exact and carries its currency; percent is a fraction', async () => {
  const rows = parseCsv(text(await send(root, PAY)));
  assert.deepEqual(rows[0], ['Order', 'Amount', 'Currency', 'Status', 'Paid on', 'Date']);
  assert.deepEqual(rows[1].slice(0, 5), ['ORD-1', '419.99', 'INR', 'Successful', '2026-03-05 01:45:09']);
  assert.deepEqual(rows[2].slice(0, 5), ['ORD-2', '123456789.05', 'INR', 'Failed', '']);
});

test('excel: typed cells, frozen bold header, filter, widths, sheets', async () => {
  const open = async (buffer) => { const b = new ExcelJS.Workbook(); await b.xlsx.load(buffer); return b; };
  const book = await open(await file(root, { ...PAY, format: 'xlsx' }));
  assert.deepEqual(book.worksheets.map((s) => s.name), ['Export info', 'Payments']);
  const [info, sheet] = book.worksheets;
  const said = Object.fromEntries(info.getSheetValues().slice(1).map((r) => [r[1], r[2]]));
  assert.deepEqual([said.Source, said.Rows, said.Sort], ['Payments', '3', 'Order (ascending)']);
  assert.match(said['Exported by'], /root@example\.test/); assert.match(said['Exported at'], /\+05:30/); assert.match(said.Application, /version 1\./);
  assert.deepEqual([sheet.views[0].state, sheet.views[0].ySplit, sheet.getRow(1).getCell(1).font.bold], ['frozen', 1, true]);
  assert.equal(sheet.autoFilter, 'A1:F4');
  assert.deepEqual(sheet.model.merges, []);
  for (let i = 1; i <= 6; i += 1) { const { width = 9 } = sheet.getColumn(i); assert.ok(width >= 8 && width <= 60); }
  const amount = sheet.getCell('B2');
  assert.deepEqual([amount.value, amount.alignment.horizontal], [419.99, 'right']); assert.match(amount.numFmt, /₹.*0\.00/);
  assert.equal(sheet.getCell('C2').value, 'INR');
  assert.equal(sheet.getCell('E2').value.toISOString(), '2026-03-05T01:45:09.000Z', 'the local wall clock');
  assert.equal(sheet.getCell('E3').value, null);

  const people1 = (await open(await file(root, { format: 'xlsx', options: { cover: false, dateFormat: 'dmy' } }))).worksheets;
  assert.equal(people1.length, 1);
  assert.deepEqual([people1[0].getCell('A4').value, people1[0].getCell('C2').value, people1[0].getCell('G2').numFmt], ['=1+1', '0012345678', 'dd/mm/yyyy'], 'text cells never become formulas or numbers');
  const same = [await file(root, { format: 'xlsx', options: { cover: false } }), await file(root, { format: 'xlsx', options: { cover: false } })];
  assert.ok(same[0].equals(same[1]));

  const split = await open(await file(root, { ...PAY, format: 'xlsx', options: { cover: false, sheetPerGroup: true } }));
  assert.deepEqual(split.worksheets.map((s) => [s.name, s.rowCount]), [['Successful', 3], ['Failed', 2]]);

  await models.Exam.create({ course: (await makeCourse())._id, title: 'Half', questionCount: 5, durationMinutes: 10, passingPercent: 62.5, maxAttempts: 1 });
  const exam = (await open(await file(root, { source: 'admin-exams', format: 'xlsx', columns: ['title', 'passingPercent'], query: {}, options: { cover: false } }))).worksheets[0].getCell('B2');
  assert.equal(exam.value, 0.625); assert.match(exam.numFmt, /%/);
});

test('json, ndjson and xml', async () => {
  const rows = JSON.parse(text(await send(root, { ...PAY, format: 'json' })));
  assert.deepEqual(Object.keys(rows[0]), ['Order', 'Amount', 'Currency', 'Status', 'Paid on', 'Date']);
  assert.deepEqual([rows[0].Amount, rows[0]['Paid on'], rows[1]['Paid on']], [419.99, '2026-03-05T01:45:09+05:30', null]);
  const lines = text(await send(root, { format: 'ndjson' })).split('\n');
  assert.equal(lines.pop(), ''); assert.equal(lines.length, 4);
  assert.deepEqual([JSON.parse(lines[0]).Address, JSON.parse(lines[1]).Phone], [PEOPLE[0].address, null]);
  const xml = text(await send(root, { ...PAY, format: 'xml' }));
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.equal(xml.match(/<row>/g).length, 3); assert.match(xml, /<Paid_on label="Paid on">2026-03-05T01:45:09\+05:30<\/Paid_on>/);
  const escaped = text(await send(root, { format: 'xml' }));
  assert.match(escaped, /&lt;b&gt;&amp;amp;&lt;\/b&gt;/); assert.match(escaped, /<Phone\/>/);
});

test('html, markdown and sql', async () => {
  const html = text(await send(root, { format: 'html' }));
  assert.match(html, /<caption>Students<\/caption>/); assert.match(html, /<th scope="col">Name<\/th>/);
  assert.match(html, /&lt;b&gt;&amp;amp;&lt;\/b&gt;/); assert.ok(html.includes('अनन्या शर्मा')); assert.doesNotMatch(html, /https?:|<script|<link/);
  const md = text(await send(root, { format: 'md', options: { cover: false } })).trimEnd().split('\n');
  assert.equal(md.length, 6);
  assert.match(md[1], /^\| :-+ \|.* -+: \|$/);
  assert.ok(md[3].includes('a \\| b \\`c\\` \\\\ \\*d\\*')); assert.ok(md[2].includes('Line one<br>Line'));
  assert.equal(new Set(md.map((l) => [...l].length)).size, 1, 'padded to one width');
  const sql = text(await send(root, { format: 'sql', columns: ['name', 'address', 'createdAt'] }));
  assert.match(sql, /CREATE TABLE "admin_students" \(\n {2}"Name" TEXT,\n {2}"Address" TEXT,\n {2}"Added" DATE\n\);/);
  assert.match(sql, /'Zoë O''Neil'/);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec(sql);
  assert.deepEqual(db.prepare('SELECT "Name", "Address" FROM admin_students').all().map((r) => [r.Name, r.Address]), PEOPLE.map((p) => [p.name, p.address.trim()]));
  assert.match(text(await send(root, { ...PAY, format: 'sql' })), /"Amount" NUMERIC\(14,2\)[^]*'ORD-2', 123456789\.05, 'INR', 'failed', NULL/);
});

test('parquet: typed schema, exact money, real nulls, every codec', async () => {
  const compressors = { GZIP: (b) => new Uint8Array(zlib.gunzipSync(b)), ZSTD: (b) => new Uint8Array(zlib.zstdDecompressSync(b)) };
  for (const [option, codec] of [['snappy', 'SNAPPY'], ['zstd', 'ZSTD'], ['gzip', 'GZIP'], ['none', 'UNCOMPRESSED']]) {
    const bytes = new Uint8Array(await file(root, { ...PAY, format: 'parquet', options: { compression: option } })).buffer;
    const meta = parquetMetadata(bytes);
    assert.equal(meta.row_groups[0].columns[0].meta_data.codec, codec);
    const field = (n) => meta.schema.find((s) => s.name === n);
    assert.deepEqual([field('amount').type, field('amount').converted_type, field('amount').scale], ['INT64', 'DECIMAL', 2]);
    assert.deepEqual([field('paidAt').type, field('paidAt').logical_type.unit, field('paidAt').logical_type.isAdjustedToUTC, field('orderRef').converted_type], ['INT64', 'MICROS', true, 'UTF8']);
    const kv = Object.fromEntries(meta.key_value_metadata.map((k) => [k.key, k.value]));
    assert.deepEqual([JSON.parse(kv.column_labels).orderRef, kv.timezone], ['Order', 'Asia/Kolkata']); assert.match(kv.export_info, /Rows: 3/);
    const rows = await parquetReadObjects({ file: bytes, compressors });
    assert.deepEqual([rows[0].amount, rows[0].paidAt.toISOString(), rows[1].amount, rows[1].paidAt, rows[1].status], [419.99, AT.toISOString(), 123456789.05, null, 'failed']);
  }
});

const pdfjs = path.resolve('../frontend/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
async function pdfPages(buffer) {
  const { getDocument } = await import(`file:///${pdfjs.replaceAll('\\', '/')}`);
  const doc = await getDocument({ data: new Uint8Array(buffer), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i += 1) { const p = await doc.getPage(i); pages.push({ text: (await p.getTextContent()).items.map((t) => t.str).join(' '), view: p.view }); }
  return pages;
}
test('pdf: scripts, rupee sign, repeated header, page numbers, orientation', { skip: !fs.existsSync(pdfjs) }, async () => {
  const pages = await pdfPages(await file(root, { ...PAY, format: 'pdf' }));
  assert.match(pages[0].text, /₹12,34,56,789\.05/); assert.match(pages[0].text, /Page 1 of 1/); assert.match(pages[0].text, /Exported by Test User on/);
  assert.ok(pages[0].view[2] < pages[0].view[3], 'five short columns stay portrait');
  const people1 = await pdfPages(await file(root, { format: 'pdf' }));
  assert.match(people1[0].text, /José Fernández/); assert.match(people1[0].text, /अनन्या/);
  const every = { ...PAY, format: 'pdf', columns: ['orderRef', 'purpose', 'uploadName', 'createdAt', 'amount', 'refundedAmount', 'method', 'status', 'paidAt', 'gatewayPaymentId', 'partner', 'failureReason'] };
  const wide = await pdfPages(await file(root, every));
  assert.ok(wide[0].view[2] > wide[0].view[3], 'twelve columns turn the page');
  const upright = await pdfPages(await file(root, { ...every, options: { orientation: 'portrait' } }));
  assert.ok(upright[0].view[2] < upright[0].view[3]);
});

const sample = (rows, format, options = {}) => ({
  stem: 's', slug: 's', name: 'Sample', format, multi: false, info: [['Source', 'Sample'], ['Filters', 'None'], ['Rows', '1']], by: 'Me', generatedAt: AT, groupBy: null,
  options: { encoding: 'utf-8', dateFormat: 'iso', orientation: 'auto', compression: 'snappy', bundle: [], cover: true, ...options },
  tables: [{ key: 's', name: 'A [very] long: name / that is over thirty-one', columns: [{ key: 'a', label: 'Text', type: 'text' }, { key: 'b', label: 'Text', type: 'number' }], rows }],
});
test('pdf: many rows and a cell taller than a page lose nothing', { skip: !fs.existsSync(pdfjs) }, async () => {
  const long = Array.from({ length: 2500 }, (_, i) => `word${i}`).join(' ');
  const pages = await pdfPages(await buildFile(sample([...Array.from({ length: 120 }, (_, i) => [`row${i}`, i]), [long, 1]], 'pdf')));
  assert.ok(pages.length > 3);
  pages.forEach((p, i) => { assert.match(p.text, /Text.*Text/); assert.ok(p.text.includes(`Page ${i + 1} of ${pages.length}`)); assert.match(p.text, /Filters: None/); });
  const all = pages.map((p) => p.text).join(' ');
  for (const w of ['row0 ', 'row119 ', 'word0 ', 'word1234 ', 'word2499 ']) assert.ok(all.includes(w), w);
});
test('names: duplicate labels and sheet names stay usable', async () => {
  assert.deepEqual(Object.keys(JSON.parse(await buildFile(sample([['x', 1]], 'json')))[0]), ['Text', 'Text (2)']);
  const book = new ExcelJS.Workbook(); await book.xlsx.load(await buildFile(sample([['x', 1]], 'xlsx')));
  assert.ok(book.worksheets[1].name.length <= 31); assert.doesNotMatch(book.worksheets[1].name, /[[\]:*?/\\]/);
  await assert.rejects(buildFile(sample([['x'.repeat(40_000), 1]], 'xlsx')), /longer than an Excel cell/);
  const nested = sample([[{ city: 'Pune', tags: ['a', 'b'] }, 1]], 'csv');
  const { prepare } = await import('../services/export/table.js');
  nested.tables = prepare(nested.tables);
  assert.equal((await buildFile(nested)).toString(), 'Text.city,Text.tags,Text\r\nPune,a; b,1\r\n');
});

test('zip: chosen formats, summary, one level; compress keeps the original', async () => {
  const zip = readZip(await file(root, { format: 'zip', options: { bundle: ['csv', 'json', 'xlsx', 'pdf'], compress: true } }));
  assert.deepEqual(zip.map((e) => e.path), [...['xlsx', 'csv', 'json', 'pdf'].map((f) => `admin-students-${TODAY}.${f}`), 'export-info.txt']);
  assert.ok(zip[1].buffer.equals(await file(root)), 'the csv inside is the csv outside');
  assert.match(zip[4].buffer.toString(), /Exported by: Test User/);
  const packed = await send(root, { options: { compress: true } });
  assert.equal(nameOf(packed), `admin-students-${TODAY}.zip`);
  assert.deepEqual(readZip(packed.body).map((e) => e.path), [`admin-students-${TODAY}.csv`, `admin-students-${TODAY}-info.txt`]);
  assert.equal(message(await send(root, { format: 'zip', options: { bundle: [] } })).message, 'Pick at least one format for the archive');
});

test('scope: filter, everything, selection', async () => {
  const query = { search: 'zo', sort: 'email:asc' };
  const names = async (extra) => parseCsv(text(await send(root, { columns: ['name'], ...extra }))).slice(1).flat();
  assert.deepEqual(await names({ query }), ["Zoë O'Neil"]);
  assert.equal((await names({ query, scope: 'all' })).length, 4);
  const res = await send(root, { columns: ['name'], query, scope: 'selected', ids: [people[1]._id, people[0]._id] });
  assert.equal(nameOf(res), `admin-students-${TODAY}-selection.csv`);
  assert.deepEqual(parseCsv(text(res)).slice(1).flat(), ['José Fernández', 'अनन्या शर्मा']);
  assert.equal((await send(root, { scope: 'selected' })).status, 422, 'an empty selection is not everything');
  assert.equal((await root.post('/api/exports/count').send(body({ query }))).body.data.rows, 1);
  const filter = JSON.stringify({ match: 'any', conditions: [{ field: 'source', op: 'in', value: ['self'] }, { field: 'name', op: 'starts_with', value: 'jos' }] });
  const summary = readZip(await file(root, { query: { filter, params: { status: 'active', from: '2026-03-01' } }, options: { compress: true } }))[1].buffer.toString();
  assert.match(summary, /Filters: Status is "Active"; Source is "Self-registered" or Name starts with "jos"/); assert.match(summary, /Date range: 2026-03-01 to today/);
});

test('server checks: permission, ownership, locked and unknown columns, input', async () => {
  assert.equal((await one.as.post('/api/exports').send(body())).status, 403);
  assert.equal((await one.as.get('/api/exports/sources/admin-students')).status, 403);
  const mine = { source: 'partner-payments', columns: ['orderRef', 'amount'], query: { sort: 'orderRef:asc' } };
  assert.deepEqual(parseCsv(text(await send(one.as, mine))).slice(1).map((r) => r[0]), ['ORD-1', 'ORD-2']);
  assert.deepEqual(parseCsv(text(await send(two.as, { ...mine, query: { params: { partner: String(one.partner._id) } } }))).slice(1).map((r) => r[0]), ['ORD-3'], 'a filter cannot widen the scope');
  assert.equal((await send(two.as, { ...mine, scope: 'selected', ids: [pays[0]._id] })).status, 422, 'another partner\'s row');

  await makeUser('admin', 'desk@example.test', { permissions: ['payments.view'] });
  const desk = await login('desk@example.test');
  const locked = (await desk.get('/api/exports/sources/admin-payments')).body.data;
  assert.equal(locked.columns.find((c) => c.key === 'partnerEmail').locked, true); assert.equal(locked.maxRows, 100_000); assert.equal(locked.groupBy.key, 'status');
  const refused = await send(desk, { ...PAY, columns: ['orderRef', 'partnerEmail'] });
  assert.deepEqual([refused.status, message(refused).code], [403, 'LOCKED_COLUMN']);
  assert.equal((await send(root, { ...PAY, columns: ['orderRef', 'partnerEmail'] })).status, 200);
  assert.equal(message(await send(root, { columns: ['name', 'passwordHash'] })).code, 'UNKNOWN_COLUMN');
  assert.equal((await send(root, { columns: [] })).status, 422);
  assert.equal((await send(root, { format: 'exe' })).status, 422);
  assert.equal((await send(root, { source: 'admin-nothing' })).status, 404);
});

test('row limit refuses instead of cutting', async () => {
  const { MAX_ROWS } = await import('../services/export/index.js');
  const before = MAX_ROWS.super_admin;
  MAX_ROWS.super_admin = 3;
  const res = await send(root); const small = await send(root, { query: { search: 'zo' } });
  MAX_ROWS.super_admin = before;
  assert.deepEqual([res.status, message(res).code, message(res).details], [422, 'ROW_LIMIT', { rows: 4, maxRows: 3 }]);
  assert.equal(small.status, 200);
});

test('every export is logged', async () => {
  await models.AuditLog.deleteMany({ action: 'export.created' });
  await send(root, { columns: ['name', 'email'] });
  const [entry, ...rest] = await models.AuditLog.find({ action: 'export.created' }).lean();
  assert.equal(rest.length, 0);
  assert.deepEqual([entry.actorName, entry.entityId, entry.summary], ['Test User', 'admin-students', '4 rows of Students as CSV (current filter)']);
  assert.deepEqual([entry.after.scope, entry.after.format, entry.after.columns, entry.after.rows], ['filtered', 'csv', ['name', 'email'], 4]);
});

test('preview shows the bytes export writes, and hands them over', async () => {
  const cut = { options: { cover: false } };
  for (const format of ['csv', 'tsv', 'json', 'ndjson', 'xml', 'md', 'sql', 'html']) {
    const p = await preview(root, { format, ...cut });
    const real = await file(root, { format, ...cut });
    assert.equal(p.view.text ?? p.view.html, new TextDecoder().decode(real), format);
    assert.deepEqual([p.size, p.totalRows, p.shownRows, p.truncated, p.sizeEstimated], [real.length, 4, 4, false, undefined]);
    const held = await root.get(`/api/exports/preview/${p.token}/download`).buffer(true).parse(binary);
    assert.ok(held.body.equals(real)); assert.equal(nameOf(held), p.filename);
  }
  const x = await preview(root, { ...PAY, format: 'xlsx' });
  assert.deepEqual(x.facts, ['2 sheets', 'frozen bold header', 'autofilter']);
  const sheet = x.view.sheets[1];
  assert.deepEqual([sheet.name, sheet.frozenRows, sheet.autofilter, sheet.rows[0][0].bold, sheet.rows[1][1].v, sheet.rows[1][1].w, sheet.rows[1][4].w], ['Payments', 1, true, true, 419.99, '₹419.99', '2026-03-05 01:45:09']);
  const pdf = await preview(root, { format: 'pdf' });
  assert.equal(pdf.view.pages, 1); assert.equal(Buffer.from(pdf.view.base64, 'base64').subarray(0, 5).toString(), '%PDF-'); assert.equal(pdf.size, Buffer.from(pdf.view.base64, 'base64').length);
  const pq = await preview(root, { ...PAY, format: 'parquet' });
  assert.deepEqual(pq.view.schema[1], { column: 'amount', type: 'DECIMAL(18, 2)', nullable: true }); assert.equal(pq.view.rows[0][1], 419.99);
  const zip = await preview(root, { format: 'zip' });
  assert.deepEqual(zip.view.entries.map((e) => [e.format, e.view.kind]), [['xlsx', 'workbook'], ['csv', 'delimited'], ['pdf', 'pdf'], ['txt', 'text']]);
  assert.equal((await one.as.get(`/api/exports/preview/${zip.token}/download`)).status, 410, 'a token works only for its owner');
  assert.equal(await models.AuditLog.countDocuments({ action: 'export.created', 'after.format': 'zip', createdAt: { $gt: new Date(Date.now() - 1000) } }), 0, 'looking is not exporting');
  await root.get(`/api/exports/preview/${zip.token}/download`);
  assert.equal(await models.AuditLog.countDocuments({ action: 'export.created', 'after.filename': zip.filename, 'after.rows': 4 }) > 0, true);
});

test('preview of a long list stops at 200 rows and says so', async () => {
  await models.Lead.insertMany(Array.from({ length: 450 }, (_, i) => ({ name: `Lead ${i}`, email: `l${i}@example.test`, source: 'Web', enquiryType: 'contact' })));
  const leads = { source: 'admin-leads', columns: ['name', 'email', 'status', 'createdAt'], query: {} };
  for (const format of ['csv', 'xlsx']) {
    const p = await preview(root, { ...leads, format });
    const real = (await file(root, { ...leads, format })).length;
    assert.deepEqual([p.totalRows, p.shownRows, p.truncated, p.sizeEstimated], [450, 200, true, true]);
    assert.ok(Math.abs(p.size - real) / real < 0.15, `${format}: about ${p.size}, really ${real}`);
    assert.equal((await root.get(`/api/exports/preview/${p.token}/download`)).status, 410);
  }
  assert.equal(parseCsv(text(await send(root, leads))).length, 451, 'the export itself is whole');
});

test('dashboards and reports', async () => {
  const shape = (await root.get('/api/exports/sources/dashboard-admin')).body.data;
  assert.equal(shape.itemsLabel, 'Panels');
  const keys = shape.columns.map((c) => c.key);
  const board = { source: 'dashboard-admin', scope: 'all', columns: keys, query: {} };
  const p = await preview(root, { ...board, format: 'xlsx' });
  assert.deepEqual(p.view.sheets.map((s) => s.name), ['Export info', 'Key figures', 'Certificates per month', 'Revenue per month', 'Certificates by type', 'Leads by status']);
  const revenue = p.view.sheets[1].rows.find((r) => r[0].v === 'Revenue (after refunds)');
  assert.deepEqual([revenue[1], revenue[2].v, revenue[3].v], [null, 424.99, 'INR']);
  const rows = parseCsv(text(await send(root, { ...board, columns: ['leadsByStatus'] })));
  assert.deepEqual(rows.slice(0, 2), [['Panel', 'Item', 'Measure', 'Value', 'Unit'], ['Leads by status', 'New', 'Leads', '450', '']], 'one clean rectangle');
  for (const format of ['json', 'xml', 'pdf', 'html', 'md', 'sql', 'parquet', 'zip']) assert.equal((await send(root, { ...board, format })).status, 200, format);
  assert.equal((await send(one.as, board)).status, 403);
  assert.equal((await send(root, { ...board, scope: 'selected', ids: [people[0]._id] })).status, 422);

  const { student, as } = await makeStudent('me@example.test');
  await models.Certificate.create({ certificateId: 'CERT-X', student: student._id, course: people[0]._id, enrollment: people[0]._id, type: 'expert', studentName: 'Asha', courseName: 'Safety', organizationName: 'O', issueDate: AT, source: 'manual' });
  for (const [who, source, key, expected] of [[one.as, 'dashboard-partner', 'payments', 'ORD-1'], [as, 'dashboard-student', 'certificates', 'CERT-X']]) {
    const all = (await who.get(`/api/exports/sources/${source}`)).body.data.columns.map((c) => c.key);
    assert.ok(all.includes(key)); assert.ok(text(await send(who, { source, scope: 'all', columns: all, query: {} })).includes(expected));
    assert.equal((await send(root, { source, scope: 'all', columns: all, query: {} })).status, 403);
  }
  assert.ok(!text(await send(two.as, { source: 'dashboard-partner', scope: 'all', columns: ['payments'], query: {} })).includes('ORD-1'));

  for (const key of ['certificates-by-type', 'certificates-by-course', 'enrollments', 'partners', 'revenue', 'payments', 'leads', 'growth']) {
    const source = (await root.get(`/api/exports/sources/report-${key}`)).body.data;
    assert.ok(source.columns.length > 1, key);
    assert.equal((await send(root, { source: `report-${key}`, columns: source.columns.map((c) => c.key), query: {} })).status, 200, key);
  }
  const month = { source: 'report-revenue', columns: ['month', 'net'] };
  assert.deepEqual(parseCsv(text(await send(root, { ...month, query: { params: { from: '2026-03-01', to: '2026-03-31' } } }))), [['Month', 'Net', 'Currency'], ['2026-03', '424.99', 'INR']]);
  assert.equal(parseCsv(text(await send(root, { ...month, query: { params: { from: '2020-01-01', to: '2020-01-31' } } }))).length, 1);
  assert.equal((await root.get('/api/exports/sources/report-nothing')).status, 404);
});

const until = async (check) => { for (let i = 0; i < 200; i += 1) { const v = await check(); if (v) return v; await new Promise((r) => { setTimeout(r, 50); }); } throw new Error('Timed out'); };
const [recover, clean] = jobs.map((j) => j.run);
test('a slow export becomes a job with an emailed link', async () => {
  handoff.ms = 0;
  const res = await root.post('/api/exports').send(body({ format: 'pdf' }));
  handoff.ms = 10_000;
  assert.equal(res.status, 202, res.body.message);
  const { jobId, filename } = res.body.data;
  assert.equal(filename, `admin-students-${TODAY}.pdf`);
  const job = await until(async () => { const j = (await root.get(`/api/exports/jobs/${jobId}`)).body.data; return j.status !== 'running' && j; });
  assert.deepEqual([job.status, job.rows, job.filename], ['ready', 5, filename]);
  const got = await root.get(`/api/exports/jobs/${jobId}/download`).buffer(true).parse(binary);
  assert.equal(got.body.length, job.size); assert.equal(nameOf(got), filename);
  const mail = await until(() => models.Notification.findOne({ template: 'exportReady' }));
  assert.equal(mail.to, 'root@example.test');
  assert.match(renderEmail('exportReady', { org: 'O', name: 'A', source: 'Students', filename, rows: 1, url: `https://x/exports/${jobId}` }).html, new RegExp(`/exports/${jobId}`));
  assert.equal((await one.as.get(`/api/exports/jobs/${jobId}`)).status, 404); assert.equal((await one.as.get(`/api/exports/jobs/${jobId}/download`)).status, 404);

  const { fileKey, expiresAt, finishedAt } = await ExportJob.findById(jobId);
  assert.equal(Math.round((expiresAt - finishedAt) / 3_600_000), 24);
  await ExportJob.updateOne({ _id: jobId }, { expiresAt: new Date(Date.now() - 1) });
  assert.equal((await root.get(`/api/exports/jobs/${jobId}`)).body.data.status, 'expired', 'even before the cleanup runs');
  assert.equal((await root.get(`/api/exports/jobs/${jobId}/download`)).status, 410);
  await clean();
  assert.equal(await readFile(fileKey), null);
  assert.equal((await ExportJob.findById(jobId)).status, 'expired');
});

test('an interrupted job is finished by another process, with access checked again', async () => {
  const caller = await models.User.findOne({ email: 'one@example.test' });
  const make = (extra) => ExportJob.create({ user: caller._id, source: 'partner-payments', name: 'Payments', filename: 'f.csv', leaseUntil: new Date(Date.now() - 1), request: { ...body({ source: 'partner-payments', columns: ['orderRef'], query: {} }), options: { encoding: 'utf-8', dateFormat: 'iso', cover: true } }, ...extra });
  const job = await make(); const worn = await make({ attempts: 3 }); const busy = await make({ leaseUntil: new Date(Date.now() + 60_000) });
  await recover();
  assert.deepEqual([(await ExportJob.findById(job._id)).status, (await ExportJob.findById(worn._id)).status, (await ExportJob.findById(busy._id)).status], ['ready', 'failed', 'running']);
  assert.ok((await readFile((await ExportJob.findById(job._id)).fileKey)).includes('ORD-1'));
  assert.equal((await one.as.get(`/api/exports/jobs/${busy._id}/download`)).status, 409);
  assert.equal((await one.as.get(`/api/exports/jobs/${worn._id}/download`)).status, 409);
  assert.equal(await models.Notification.countDocuments({ template: 'exportFailed' }), 1);

  await saveFile('exports/x', Buffer.from('x'));
  await models.Partner.updateOne({ _id: one.partner._id }, { status: 'inactive' });
  const late = await make();
  await recover();
  assert.equal((await ExportJob.findById(late._id)).status, 'failed', 'a partner switched off since then gets no file');
  assert.equal((await one.as.get(`/api/exports/jobs/${job._id}/download`)).status, 403);
  await models.Partner.updateOne({ _id: one.partner._id }, { status: 'active' });
});

test('rows of one parent: every scope keeps the parent and checks it', async () => {
  const course = await makeCourse();
  const exam = (title) => ({ title, course: course._id, passingPercent: 50, questionCount: 1, durationMinutes: 10, maxAttempts: 1 });
  const [e1, e2] = await models.Exam.insertMany([exam('One'), exam('Two')]);
  const [q1, , q3] = await models.Question.create([{ exam: e1._id, text: 'First', options: ['a', 'b'], correctIndex: 0 }, { exam: e1._id, text: 'Second', options: ['a', 'b'], correctIndex: 1 }, { exam: e2._id, text: 'Elsewhere', options: ['a', 'b'], correctIndex: 0 }], { ordered: true });
  const params = { exam: String(e1._id) };
  const ask = (scope, extra) => ({ source: 'admin-exam-questions', columns: ['text', 'answer'], scope, query: { params }, ...extra });
  const texts = async (extra) => parseCsv(text(await send(root, extra))).slice(1).map((r) => r[0]);
  const count = async (extra) => (await root.post('/api/exports/count').send(body(extra))).body.data.rows;
  assert.deepEqual(await texts(ask('filtered')), ['First', 'Second']);
  assert.deepEqual(await texts(ask('selected', { ids: [String(q1._id)] })), ['First']);
  assert.deepEqual(await texts(ask('all', { query: { params, search: 'first' } })), ['First', 'Second'], 'all drops the search but not the exam');
  assert.equal(await count(ask('all')), 2);
  assert.equal((await preview(root, ask('selected', { ids: [String(q1._id)] }))).totalRows, 1);

  // An id from another exam is never included, alone or next to a good one.
  assert.deepEqual(await texts(ask('selected', { ids: [String(q1._id), String(q3._id)] })), ['First']);
  assert.equal((await send(root, ask('selected', { ids: [String(q3._id)] }))).status, 422);
  assert.equal(await count(ask('selected', { ids: [String(q3._id)] })), 0);
  for (const scope of ['filtered', 'all', 'selected']) assert.equal((await send(root, ask(scope, { ids: [String(q1._id)], query: {} }))).status, 422, `${scope} without an exam`);
  assert.equal((await send(one.as, ask('all'))).status, 403);

  // A background job narrows the same way, also when another process finishes it.
  handoff.ms = 0;
  const started = await root.post('/api/exports').send(body(ask('selected', { ids: [String(q1._id), String(q3._id)] })));
  handoff.ms = 10_000;
  assert.equal(started.status, 202);
  const { jobId } = started.body.data;
  const finished = () => until(async () => { const j = (await root.get(`/api/exports/jobs/${jobId}`)).body.data; return j.status !== 'running' && j; });
  assert.deepEqual([(await finished()).status, (await finished()).rows], ['ready', 1]);
  await ExportJob.updateOne({ _id: jobId }, { status: 'running', leaseUntil: new Date(Date.now() - 1) });
  await recover();
  assert.equal((await finished()).rows, 1);
  const again = await root.get(`/api/exports/jobs/${jobId}/download`).buffer(true).parse(binary);
  assert.ok(text(again).includes('First') && !text(again).includes('Elsewhere'));

  const upload = (partner, name) => models.ExcelUpload.create({ partner: partner._id, originalName: name, fileHash: name, rows: [{ rowNumber: 2, name: `Row of ${name}`, email: `${name}@example.test`, phone: '', course: course.title, certificateType: 'completion' }] });
  const [mine, theirs] = [await upload(one.partner, 'mine'), await upload(two.partner, 'theirs')];
  const rowsOf = (u, scope) => ({ source: 'upload-rows', columns: ['rowNumber', 'name'], scope, ids: ['2'.padStart(24, '0')], query: { params: { upload: String(u._id) } } });
  for (const scope of ['filtered', 'all', 'selected']) {
    assert.deepEqual(parseCsv(text(await send(one.as, rowsOf(mine, scope)))).slice(1), [['2', 'Row of mine']], scope);
    assert.equal((await send(one.as, rowsOf(theirs, scope))).status, 404, `${scope} of another partner`);
    for (const path of ['preview', 'count']) assert.equal((await one.as.post(`/api/exports/${path}`).send(body(rowsOf(theirs, scope)))).status, 404, `${path} ${scope} of another partner`);
  }
  assert.equal(parseCsv(text(await send(root, rowsOf(theirs, 'all')))).length, 2, 'staff may');
});

test('big files are written on another thread and match', async () => {
  await models.Lead.insertMany(Array.from({ length: 6000 }, (_, i) => ({ name: `Bulk ${i}`, email: `k${i}@example.test`, source: 'Web', enquiryType: 'contact' })));
  const big = { source: 'admin-leads', columns: ['name', 'email', 'source', 'enquiryType', 'status', 'priority', 'createdAt'], query: { sort: 'email:asc' } };
  handoff.ms = 60_000; // a loaded test machine must not turn this into a job
  assert.equal(parseCsv(text(await send(root, big))).length, 6451);
  const bytes = new Uint8Array(await file(root, { ...big, format: 'parquet' })).buffer;
  assert.equal(Number(parquetMetadata(bytes).num_rows), 6450);
  handoff.ms = 10_000;
});
