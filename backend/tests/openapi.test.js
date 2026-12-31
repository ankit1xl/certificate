import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { api, login, makeAdmin, makePartner, makeStudent, makeUser } from './helpers.js';
import app from '../app.js';
import { examples } from '../openapi/endpoints.js';
import { apiRoutes, buildDocument, summaries } from '../openapi/index.js';
import { FILES } from '../routes/docsRoutes.js';

const routes = apiRoutes(app);
const doc = buildDocument(app);
const operations = Object.entries(doc.paths).flatMap(([address, methods]) => Object.entries(methods).map(([method, op]) => ({ at: `${method.toUpperCase()} ${address}`, address, method, op })));
const find = (at) => operations.find((o) => o.at === at).op;
const lookUp = (ref) => ref.slice(2).split('/').reduce((v, part) => v?.[part], doc);
const real = (x) => (x.$ref ? lookUp(x.$ref) : x);
function walk(value, visit) {
  if (value === null || typeof value !== 'object') return;
  visit(value);
  Object.values(value).forEach((v) => walk(v, visit));
}

test('every route has a summary, and every summary a route', () => {
  const known = routes.map((r) => r.key);
  assert.deepEqual(known.filter((key) => !summaries.has(key)), [], 'these routes need a line in openapi/endpoints.js');
  assert.deepEqual([...summaries.keys()].filter((key) => !known.includes(key)), [], 'these lines in openapi/endpoints.js name a route that does not exist');
  for (const [key, { summary }] of summaries) assert.ok(summary?.trim() && summary.length <= 80 && !summary.endsWith('.'), `${key}: one short line without a full stop`);
  assert.equal(operations.length, new Set(known).size);
  assert.ok(operations.length > 150);
});

test('the document is well formed', () => {
  assert.equal(doc.openapi, '3.1.0');
  walk(doc, (v) => { if (typeof v.$ref === 'string') assert.ok(lookUp(v.$ref), `${v.$ref} leads nowhere`); });
  const ids = operations.map((o) => o.op.operationId);
  assert.equal(new Set(ids).size, ids.length, 'operationIds are unique');
  const tags = doc.tags.map((t) => t.name);
  assert.equal(new Set(tags).size, tags.length);
  for (const { at, address, method, op } of operations) {
    assert.deepEqual(op.tags.filter((t) => !tags.includes(t)), [], at);
    const parameters = op.parameters.map(real);
    assert.deepEqual(parameters.filter((p) => p.in === 'path').map((p) => p.name), [...address.matchAll(/{(\w+)}/g)].map((m) => m[1]), `${at}: parameters of the address`);
    assert.equal(new Set(parameters.map((p) => `${p.in} ${p.name}`)).size, parameters.length, at);
    for (const p of parameters) { assert.ok(p.schema, `${at}: ${p.name}`); if (p.in === 'path') assert.equal(p.required, true); }
    if (method === 'get') assert.equal(op.requestBody, undefined, at);
    assert.ok(Object.keys(op.responses).some((s) => /^2\d\d$/.test(s)), at);
    for (const [status, answer] of Object.entries(op.responses)) assert.ok(/^[2-5]\d\d$|^default$/.test(status) && real(answer).description, `${at}: ${status}`);
    for (const scheme of op.security.flatMap(Object.keys)) assert.ok(doc.components.securitySchemes[scheme], `${at}: ${scheme}`);
  }
  // Express checks an address from top to bottom, so two that look the same to a caller would hide one another.
  assert.equal(new Set(operations.map((o) => o.at.replace(/{\w+}/g, '{}'))).size, operations.length);
});

test('words about parameters and examples are used', () => {
  for (const [key, { params = {} }] of summaries) {
    const { op } = operations.find((o) => o.at === key.replace(/:(\w+)/g, '{$1}'));
    for (const name of Object.keys(params)) assert.ok(op.parameters.map(real).some((p) => p.name === name), `${key} has no parameter "${name}"`);
  }
  const used = new Set();
  walk(doc.paths, (v) => Object.entries(v).forEach(([name, field]) => { if (field?.examples) used.add(name); }));
  assert.deepEqual(Object.keys(examples).filter((name) => !used.has(name)), [], 'the real checks refuse these examples everywhere');
});

test('complete example bodies are accepted by the real checks', () => {
  const given = routes.filter((r) => summaries.get(r.key)?.example);
  assert.ok(given.length > 10);
  for (const { key, notes } of given) {
    const checks = notes.map((n) => n.schemas?.body).filter(Boolean);
    assert.ok(checks.length, `${key} takes no body`);
    for (const check of checks) assert.deepEqual(check.safeParse(summaries.get(key).example).error?.issues, undefined, key);
  }
});

test('access, bodies, files and limits come from the routers', () => {
  const list = find('GET /admin/students');
  assert.deepEqual(list.security, [{ accessToken: [] }]);
  assert.match(list.description, /`students\.view`/);
  assert.ok(list.responses[401] && list.responses[403] && list.responses[422] && list.responses[429]);
  assert.ok(list.parameters.some((p) => p.$ref === '#/components/parameters/page') && list.parameters.some((p) => p.name === 'status' && p.schema.enum.includes('active')));
  assert.equal(list.responses[200].content['application/json'].schema.$ref, '#/components/schemas/List');
  assert.match(find('GET /admin/staff').description, /\*\*Access:\*\* Super admins\./);
  assert.match(find('POST /scheduled-reports').description, /Staff with `reports\.manage`, and super admins\. Partners/);
  assert.match(find('GET /students/profile').description, /\*\*Access:\*\* Students\./);

  const login = find('POST /auth/login');
  assert.deepEqual(login.security, []);
  assert.match(login.description, /30 requests in 15 minutes/);
  const { schema } = login.requestBody.content['application/json'];
  assert.deepEqual(schema.required, ['email', 'password']);
  assert.equal(schema.properties.email.format, 'email');
  assert.deepEqual(find('GET /pricing').security, [{}, { accessToken: [] }]);
  assert.equal(find('POST /payments/webhook').responses[429], undefined, 'it runs before the general limit');

  const apply = find('POST /partners/register').requestBody.content['multipart/form-data'].schema;
  assert.ok(apply.properties.registration.format === 'binary' && apply.properties.email && apply.required.includes('country'));
  assert.deepEqual(find('POST /partners/upload-excel').requestBody.content['multipart/form-data'].schema.required, ['file']);
  const id = find('GET /admin/students/{id}').parameters[0].schema.pattern;
  assert.ok(new RegExp(id).test('ABCDEF0123456789abcdef01'), 'upper case is accepted, as by the real check');
});

test('no real addresses or secrets', () => {
  const text = JSON.stringify(doc);
  assert.deepEqual([...text.matchAll(/[\w.+-]+@[\w.-]+\.\w+/g)].map((m) => m[0]).filter((e) => !e.endsWith('@example.test')), []);
  for (const name of ['JWT_ACCESS_SECRET', 'IP_HASH_SECRET', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']) assert.ok(!text.includes(process.env[name]), name);
});

test('the page and its files are served under the usual security policy', async () => {
  const json = await (await makeAdmin()).get('/api/openapi.json');
  assert.deepEqual([json.status, json.headers['cache-control']], [200, 'private, no-store']);
  assert.deepEqual(json.body, JSON.parse(JSON.stringify(doc)));
  const page = await api.get('/api/docs');
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
  assert.equal(page.headers['content-security-policy'], (await api.get('/api/health')).headers['content-security-policy']);
  assert.ok(!/<script(?![^>]*\ssrc=)|<style|\son\w+=|https?:/.test(page.text), 'nothing inline and nothing from elsewhere');
  const used = [...page.text.matchAll(/(?:src|href)="\/api\/docs\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(used.sort(), Object.keys(FILES).sort());
  for (const name of used) assert.equal((await api.get(`/api/docs/${name}`)).status, 200, name);
  for (const other of ['index.html', 'swagger-ui.js', 'swagger-initializer.js', 'package.json', '..%2Findex.js', 'constructor']) assert.equal((await api.get(`/api/docs/${other}`)).status, 404, other);
});

test('only super admins can read the document', async () => {
  assert.equal((await api.get('/api/openapi.json')).status, 401);
  await makeUser('admin', 'staff@example.test', { permissions: ['settings.manage', 'reports.view'] });
  const others = [await login('staff@example.test'), (await makePartner('partner@example.test', 'North College')).as, (await makeStudent('student@example.test')).as];
  for (const as of others) assert.equal((await as.get('/api/openapi.json')).status, 403);
  for (const file of ['', ...Object.keys(FILES)]) if (!file.startsWith('swagger')) assert.ok(!(await api.get(`/api/docs/${file}`)).text.includes('/admin/'), `${file} gives nothing away`);
});

test('Vercel packs the files of the page', () => {
  const { includeFiles } = JSON.parse(fs.readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).functions['api/index.js'];
  assert.ok(includeFiles.length <= 256, 'the longest value Vercel accepts');
  const root = path.join(import.meta.dirname, '..', '..');
  const packed = fs.globSync(includeFiles, { cwd: root }).map((f) => path.resolve(root, f));
  for (const [name, folder] of Object.entries(FILES)) assert.ok(packed.includes(path.join(folder, name)), name);
  assert.ok(packed.includes(path.join(FILES['page.css'], 'index.html')));
});

test('API_DOCS=false switches both addresses off', () => {
  const script = `const { default: app } = await import('./app.js'); const { default: request } = await import('supertest');
    const answers = await Promise.all(['openapi.json', 'docs', 'docs/start.js', 'openapi'].map((p) => request(app).get('/api/' + p)));
    console.log(JSON.stringify(answers.map((r) => [r.status, r.body.code]))); process.exit();`;
  const read = (API_DOCS) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, API_DOCS }, encoding: 'utf8' }).trim().split('\n').at(-1)).map(([status]) => status);
  assert.deepEqual(read('false'), [404, 404, 404, 404]);
  assert.deepEqual(read(''), [401, 200, 200, 404]);
});
