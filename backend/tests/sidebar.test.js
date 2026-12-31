// featureos:draggable-sidebar@1.1.1
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { api, makeAdmin, makePartner, makeStudent, models } from './helpers.js';

const { User } = models;
beforeEach(async () => { await Promise.all([User, models.Partner, models.Student].map((m) => m.deleteMany({}))); });
const ORDER = { v: 2, groups: [{ g: 'business', items: ['leads', 'students'] }, { g: 'manage', items: ['dashboard'] }] };
const put = (as, key, value) => as.put(`/api/me/preferences/sidebar-${key}`).send({ value });
const stored = async (email) => (await User.findOne({ email }).select('+preferences').lean()).preferences;

test('only a signed-in person can save, and only their own menu', async () => {
  assert.equal((await api.put('/api/me/preferences/sidebar-order').send({ value: ORDER })).status, 401);
  const [admin, other] = [await makeAdmin(), await makeAdmin('second@example.test')];
  assert.equal((await put(admin, 'order', ORDER)).status, 200);
  const all = await User.find().select('+preferences').lean();
  assert.equal(all.filter((u) => u.preferences?.sidebarOrder).length, 1);
  assert.equal((await put(other, 'width', 300)).status, 200);
  const after = await User.find().select('+preferences').lean();
  assert.deepEqual(after.map((u) => [Boolean(u.preferences?.sidebarOrder), Boolean(u.preferences?.sidebarWidth)]).sort(), [[false, true], [true, false]]);
});

test('partners and students can arrange their menu too', async () => {
  const { as: partner } = await makePartner('p@example.test', 'North College'); const { as: student } = await makeStudent('s@example.test');
  for (const as of [partner, student]) assert.equal((await put(as, 'order', { v: 2, groups: [{ g: 'main', items: ['b', 'a'] }] })).status, 200);
});

test('what is not a menu order is refused and leaves the saved one alone', async () => {
  const admin = await makeAdmin();
  await put(admin, 'order', ORDER);
  const [{ email }] = await User.find().lean();
  const before = JSON.stringify(await stored(email));
  const items = (...ids) => ({ v: 2, groups: [{ g: 'manage', items: ids }] });
  for (const bad of [null, 'x', ['dashboard'], {}, { v: 1, groups: [] }, { v: 2, groups: [] }, items(1), items('a', 'a'), items('brand'), items('account'), items('$where'), { v: 2, groups: [{ g: 'a', items: ['x'] }, { g: 'b', items: ['x'] }] }]) assert.equal((await put(admin, 'order', bad)).status, 422, JSON.stringify(bad));
  for (const bad of [null, '300', {}, undefined]) assert.equal((await put(admin, 'width', bad)).status, 422, JSON.stringify(bad));
  assert.equal(JSON.stringify(await stored(email)), before);
});

test('the width stays in range and never touches the order', async () => {
  const admin = await makeAdmin();
  await put(admin, 'order', ORDER);
  assert.deepEqual([(await put(admin, 'width', 9000)).body.data.value, (await put(admin, 'width', 1)).body.data.value, (await put(admin, 'width', 300.4)).body.data.value], [360, 232, 300]);
  const [{ email }] = await User.find().lean();
  assert.deepEqual(await stored(email), { sidebarOrder: ORDER, sidebarWidth: 300 });
});

test('signing in, refreshing and signing out give the order back and never write it', async () => {
  const admin = await makeAdmin();
  await put(admin, 'order', ORDER);
  const [{ _id, email }] = await User.find().lean();
  await User.updateOne({ _id }, { passwordHash: await User.hashPassword('Password123') });
  const before = JSON.stringify(await stored(email));
  for (let i = 0; i < 2; i += 1) {
    const signed = await api.post('/api/auth/login').send({ email, password: 'Password123' });
    assert.deepEqual(signed.body.data.user.preferences, { sidebarOrder: ORDER });
    const cookie = signed.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
    const again = await api.post('/api/auth/refresh').set('Cookie', cookie);
    assert.deepEqual(again.body.data.user.preferences, { sidebarOrder: ORDER });
    assert.equal((await api.post('/api/auth/logout').set('Cookie', again.headers['set-cookie'].map((c) => c.split(';')[0]).join('; '))).status, 200);
  }
  assert.equal(JSON.stringify(await stored(email)), before);
});

test('a damaged value is handed on as it is and stays for inspection', async () => {
  await makeAdmin();
  const [{ _id, email }] = await User.find().lean();
  await User.updateOne({ _id }, { passwordHash: await User.hashPassword('Password123'), preferences: { sidebarOrder: 'broken', sidebarWidth: 'wide' } });
  const signed = await api.post('/api/auth/login').send({ email, password: 'Password123' });
  assert.deepEqual([signed.status, signed.body.data.user.preferences], [200, { sidebarOrder: 'broken', sidebarWidth: 'wide' }]);
  assert.deepEqual(await stored(email), { sidebarOrder: 'broken', sidebarWidth: 'wide' });
});
