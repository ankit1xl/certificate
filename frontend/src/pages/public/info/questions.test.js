import assert from 'node:assert/strict';
import { test } from 'node:test';
import { helpGroups, helpPages, searchHelp } from './questions.js';

const pages = helpPages({ allowStudentRegistration: false });
const items = pages.flatMap((p) => p.groups.flatMap((g) => g.items));

test('every question has its own name, text and answer', () => {
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  assert.equal(new Set(items.map((i) => i.question)).size, items.length);
  assert.ok(items.every((i) => i.question && i.answer && !/undefined|null/.test(i.answer)));
});
test('the search needs every word, ignores case and puts questions first', () => {
  assert.equal(searchHelp(pages, 'LINKEDIN')[0].id, 'linkedin');
  assert.equal(searchHelp(pages, 'spreadsheet col')[0].id, 'columns');
  assert.deepEqual(searchHelp(pages, 'linkedin zebra'), []);
  assert.deepEqual(searchHelp(pages, ' ?! '), []);
});
test('answers follow the settings', () => {
  const pay = (site) => JSON.stringify(helpGroups('/help/partners', site));
  assert.ok(pay({ supportEmail: 'help@example.test' }).includes('write to help@example.test'));
  assert.ok(!pay({}).includes('write to undefined'));
});
