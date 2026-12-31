import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { api, login, makeAdmin, makeCourse, makeUser, PASSWORD } from './helpers.js';
import { openPlaces } from '../services/legalService.js';
import { SITE_PAGES } from '../utils/sitePages.js';

const info = new URL('../../frontend/src/pages/public/info/', import.meta.url);
/** The paths in the registry. Read as text, because its icons need packages of the frontend. */
const registry = [...fs.readFileSync(new URL('pages.js', info), 'utf8').matchAll(/^ {4}\['(\/[^']*)', '/gm)].map((m) => m[1]);
const fileName = (path) => path.split(/[/-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');

test('every information page has its file, and every file its entry', () => {
  assert.equal(registry.length, 28);
  assert.deepEqual(fs.readdirSync(info).filter((f) => f.endsWith('.jsx')).sort(), registry.map((p) => `${fileName(p)}.jsx`).sort());
});
test('the sitemap knows the same pages as the website', () => assert.deepEqual(SITE_PAGES.slice(5), registry));

test('sitemap and robots', async () => {
  const course = await makeCourse(); const draft = await makeCourse({ isPublished: false }); const old = await makeCourse({ archivedAt: new Date() });
  const res = await api.get('/sitemap.xml');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/xml/);
  const xml = res.text ?? res.body.toString();
  assert.ok(xml.includes('<loc>https://certs.example.test/how-it-works</loc>') && xml.includes(`/courses/${course.slug}</loc>`));
  for (const hidden of [draft.slug, old.slug, '/privacy', '/admin', '/r/', '/verify/']) assert.ok(!xml.includes(`${hidden}</loc>`) && !xml.includes(`.test${hidden}`), hidden);
  const robots = (await api.get('/robots.txt')).text;
  assert.match(robots, /^Sitemap: https:\/\/certs\.example\.test\/sitemap\.xml$/m);
  // A rule matches the start of an address: /partner/ must not shut out /partners.
  const rules = [...robots.matchAll(/^Disallow: (\S+)/gm)].map((m) => m[1]);
  assert.deepEqual(SITE_PAGES.filter((p) => rules.some((r) => p.startsWith(r))), []);
  for (const p of ['/admin/students', '/partner/upload', '/student/exams', '/r/token']) assert.ok(rules.some((r) => p.startsWith(r)), p);
});

test('legal pages stay hidden until every open place is filled in', async () => {
  const admin = await makeAdmin();
  const { legal } = (await admin.get('/api/admin/settings')).body.data;
  for (const [key, page] of Object.entries(legal)) {
    assert.equal(page.published, false); assert.equal(page.isDraft, true);
    assert.ok(openPlaces(page.text).length > 1, `${key} has open places`);
    assert.equal((await api.get(`/api/legal/${key}`)).status, 404);
  }
  assert.deepEqual((await api.get('/api/settings')).body.data.legal, []);
  const save = (body, key = 'terms') => admin.put(`/api/admin/settings/legal/${key}`).send(body);
  const refused = await save({ text: legal.terms.text, published: true });
  assert.equal(refused.status, 422); assert.equal(refused.body.code, 'OPEN_PLACES');
  assert.equal((await api.get('/api/legal/terms')).status, 404);
  assert.equal((await save({ text: legal.terms.text, published: false })).status, 200, 'a text with open places can be kept');
  assert.equal((await api.get('/api/legal/terms')).status, 404);
  assert.equal((await save({ text: '', published: false })).status, 422);
  assert.equal((await save({ text: 'x', published: true }, 'imprint')).status, 422);

  assert.equal((await save({ text: '## One\nText', published: true })).status, 200);
  assert.equal((await api.get('/api/legal/terms')).body.data.text, '## One\nText');
  assert.deepEqual((await api.get('/api/settings')).body.data.legal, ['/terms']);
  assert.ok((await api.get('/sitemap.xml')).text.includes('/terms</loc>'));
  assert.equal((await api.get('/api/legal/privacy')).status, 404);
  await admin.put('/api/admin/settings').send({ organizationName: 'New name' });
  assert.equal((await api.get('/api/legal/terms')).status, 200, 'other settings leave it alone');
  assert.equal((await save({ text: '## One\nText', published: false })).status, 200);
  assert.equal((await api.get('/api/legal/terms')).status, 404);
  assert.equal((await api.get('/api/legal/constructor')).status, 404);
});

test('only staff who may change settings can change legal pages', async () => {
  await makeUser('admin', 'viewer@example.test', { permissions: ['settings.view'] });
  const viewer = await login('viewer@example.test', PASSWORD);
  assert.equal((await viewer.put('/api/admin/settings/legal/terms').send({ text: 'x', published: true })).status, 403);
  assert.equal((await api.put('/api/admin/settings/legal/terms').send({ text: 'x', published: true })).status, 401);
});
