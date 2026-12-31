// Browser test of the built app against a temporary database. Build the frontend first.
// Usage: npm test            (screenshots go to e2e/screenshots)
// E2E_DIST=<folder> tests the pages of another build than frontend/dist, which must still exist for the server to start with.
// It needs no internet: a stand-in answers for the YouTube player.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { SITE_PAGES } from '../backend/utils/sitePages.js';

const here = import.meta.dirname;
const backend = path.join(here, '..', 'backend');
const need = createRequire(path.join(backend, 'package.json'));
const { MongoMemoryServer } = need('mongodb-memory-server');
const { MongoClient, ObjectId } = need('mongodb');
const XLSX = need('xlsx');
const axe = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const shots = path.join(here, 'screenshots');
fs.mkdirSync(shots, { recursive: true });

const PORT = 5059; const URL_ = `http://localhost:${PORT}`; const PASS = 'Password123';
const problems = [];
const systemBinary = ['C:/Program Files/MongoDB/Server/7.0/bin/mongod.exe', '/usr/bin/mongod'].find((p) => fs.existsSync(p));
const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 }, binary: systemBinary ? { systemBinary } : undefined });
const storage = fs.mkdtempSync(path.join(process.env.TEMP ?? '/tmp', 'cert-e2e-'));
const env = {
  ...process.env, NODE_ENV: 'development', PORT, MONGODB_URI: mongo.getUri('e2e'), JWT_ACCESS_SECRET: 'e'.repeat(40), IP_HASH_SECRET: 'e'.repeat(20), APP_URL: URL_, STORAGE_DIR: storage,
  SMTP_HOST: '', MAIL_FROM: '', BLOB_READ_WRITE_TOKEN: '', CRON_SECRET: '', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '', SEED_ADMIN_EMAIL: 'admin@example.test', SEED_ADMIN_PASSWORD: PASS, SEED_ADMIN_NAME: 'Priya Admin',
};
await new Promise((resolve, reject) => { spawn(process.execPath, ['scripts/seed.js'], { cwd: backend, env, stdio: 'inherit' }).on('exit', (c) => (c ? reject(new Error('seed failed')) : resolve())); });
let log = '';
const server = spawn(process.execPath, ['server.js'], { cwd: backend, env });
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; process.stderr.write(d); });
const until = async (test, what) => { for (let i = 0; i < 300; i += 1) { const v = await test(); if (v) return v; await new Promise((r) => { setTimeout(r, 100); }); } throw new Error(`Timed out waiting for ${what}`); };
await until(() => log.includes('API ready'), 'server');

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'chrome' });
/** Pages and files from E2E_DIST. Everything else, security headers included, still comes from the server. */
async function useBuild(context, dist) {
  await context.route((url) => url.origin === URL_ && !url.pathname.startsWith('/api'), async (route) => {
    const file = path.join(dist, decodeURIComponent(new URL(route.request().url()).pathname));
    if (path.extname(file) && fs.existsSync(file)) return route.fulfill({ path: file });
    if (route.request().resourceType() !== 'document') return route.continue();
    return route.fulfill({ response: await route.fetch({ maxRedirects: 0 }), body: fs.readFileSync(path.join(dist, 'index.html'), 'utf8') });
  });
}
// Speaks like YouTube's player for a 20-second video, at double speed: the fastest the server accepts.
const PLAYER = `<!doctype html><html lang="en"><title>Player</title><button onclick="play()">Play</button><button onclick="now = 18.5; play()">Skip to the end</button><script>
let now = Number(new URLSearchParams(location.search).get('start') || 0), timer = 0, known = false;
const send = (event, info) => parent.postMessage(JSON.stringify({ event, info }), '*');
const tell = (playerState) => send('infoDelivery', { currentTime: now, duration: 20, playerState });
function play() { clearInterval(timer); send('onStateChange', 1); tell(1); timer = setInterval(() => { now = Math.min(20, now + 0.5); tell(1); if (now >= 20) { clearInterval(timer); now = 0; send('onStateChange', 0); } }, 250); }
onmessage = (e) => { if (!known && JSON.parse(e.data).event === 'listening') { known = true; send('initialDelivery', { currentTime: now, duration: 20, playerState: 5 }); } };
</script></html>`;
async function standIn(route) {
  if (!route.request().headers().referer) problems.push('The video player gets no referrer, so YouTube would refuse to play');
  await route.fulfill({ contentType: 'text/html', body: PLAYER });
}
function watch(page, name) {
  page.on('pageerror', (e) => problems.push(`${name} ${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/status of (401|402|409|422|503)/.test(m.text())) problems.push(`${name} ${page.url()}: ${m.text()}`); });
}
async function session(name, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 }, acceptDownloads: true, ...options });
  if (process.env.E2E_DIST) await useBuild(context, path.resolve(process.env.E2E_DIST));
  await context.route('https://www.youtube-nocookie.com/**', standIn);
  const page = await context.newPage();
  page.setDefaultTimeout(7_000);
  watch(page, name);
  return page;
}
const button = (p, name, exact = true) => p.getByRole('button', { name, exact });
async function signIn(page, email) {
  await page.goto(`${URL_}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASS);
  await button(page, 'Sign in').click();
  await page.waitForURL(/dashboard/);
}
const step = (s) => console.log(`- ${s}`);

/** Sideways scrolling and accessibility faults on the page as it is now. */
async function inspect(page, label) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) problems.push(`${label}: page is ${wide}px too wide`);
  await page.evaluate(axe);
  const { violations } = await page.evaluate(() => globalThis.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
  for (const v of violations) problems.push(`${label}: ${v.id}: ${v.nodes.slice(0, 2).map((n) => `${n.html.slice(0, 140)} ${n.any[0]?.message ?? ''}`).join(' | ')}`);
}

/** Lesson 1 needs its quiz, lesson 2 reading time and lesson 3 a watched video, one after the other. */
async function lessons(student) {
  step('student finishes the lessons in order: quiz, reading time, video');
  await student.getByText('Locked. Finish lesson 1 first.').first().waitFor();
  await button(student, 'Check answers').click();
  await student.getByText('Choose an answer for every question.').waitFor();
  await student.getByLabel('Water').check();
  await button(student, 'Check answers').click();
  await student.getByText('0 of 1 correct.').waitFor();
  await student.getByText(/You can try again in/).waitFor();
  await inspect(student, 'lesson with quiz');
  await student.screenshot({ path: `${shots}/lesson-quiz.png`, fullPage: true });
  // Instead of waiting a minute, the wrong try is moved a minute into the past.
  const db = await MongoClient.connect(env.MONGODB_URI);
  const moved = await db.db().collection('lessonprogresses').updateMany({ enrollment: new ObjectId(student.url().split('/').pop()), quizFailedAt: { $type: 'date' } }, [{ $set: { quizFailedAt: { $subtract: ['$quizFailedAt', 61_000] } } }]);
  await db.close();
  if (moved.modifiedCount !== 1) throw new Error('No wrong try was stored');
  await student.reload();
  await student.getByLabel('Oxygen').check();
  await button(student, 'Check answers').click();
  await student.getByText('You finished this lesson').waitFor();
  await button(student, 'Next lesson: Escape routes').click();
  await student.getByText(/You can mark this as done in 0:\d\d/).waitFor();
  await button(student, 'Mark as done').click({ force: true }); // ignored: it waits for the reading time
  await student.getByText(/You can mark this as done in/).waitFor({ state: 'detached', timeout: 20_000 });
  if (await student.getByText('You finished this lesson').count()) problems.push('A text lesson was finished before its reading time');
  await button(student, 'Mark as done').click();
  await button(student, 'Next lesson: Using an extinguisher').click();
  const player = student.frameLocator('iframe');
  const watched = async () => Number(/\d+/.exec(await student.getByText(/^Watched \d+%/).textContent())[0]);
  await button(player, 'Skip to the end').click();
  await until(async () => await watched() > 0, 'the end of the video to be counted');
  await student.waitForTimeout(1_500);
  if (await watched() > 20 || await student.getByText('You finished this lesson').count()) problems.push('Skipping to the end of a video counts as watching it');
  await inspect(student, 'lesson with video');
  await student.screenshot({ path: `${shots}/lesson-video.png`, fullPage: true });
  await button(player, 'Play').click();
  await until(async () => await watched() >= 30, 'the video to play');
  await student.reload(); // what was watched is sent while the page closes
  await student.getByText(/^Watched \d+%/).waitFor();
  if (await watched() < 25) problems.push(`Leaving a video lost progress: ${await watched()}% left`);
  if (await student.getByRole('link', { name: 'Issued' }).count()) problems.push('A certificate was issued before the lessons were done');
  await button(player, 'Play').click();
  await student.getByText('You finished this lesson').waitFor({ timeout: 20_000 });
  await student.getByRole('link', { name: 'Issued' }).waitFor();
}

/** Refused when signed out or in another account; the admin comes back to it after signing in. */
async function documentation(student) {
  step('only the admin reads the API documentation');
  const outsider = await session('outsider');
  await outsider.goto(`${URL_}/api/docs`);
  await outsider.getByText('The API documentation is only for the admin.').waitFor();
  await inspect(outsider, 'documentation, signed out');
  await outsider.getByRole('link', { name: 'Sign in as admin' }).click();
  await outsider.getByLabel('Email').fill('admin@example.test');
  await outsider.getByLabel('Password').fill(PASS);
  await button(outsider, 'Sign in').click();
  await outsider.getByText('/api/admin/students', { exact: true }).or(outsider.getByRole('heading', { name: /^Admin: students/ })).first().waitFor();
  await outsider.context().close();
  const studentDocs = await student.context().newPage();
  await studentDocs.goto(`${URL_}/api/docs`);
  await studentDocs.getByText('You are signed in with another account.').waitFor();
  await studentDocs.close();
}

/** The main menu with mouse and keyboard, the drawer on a phone, and every link in the menu and the footer. */
async function siteMenu(page) {
  step('visitor uses the menu');
  await page.goto(URL_, { waitUntil: 'networkidle' });
  const menu = page.getByRole('navigation', { name: 'Main' }); const panel = page.locator('.menu-panel');
  const links = new Set(await page.locator('footer a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute('href'))));
  for (const name of ['Courses', 'Certificates', 'Solutions', 'Partners', 'Help']) {
    await menu.getByRole('button', { name, exact: true }).click();
    await panel.waitFor();
    if (await panel.count() !== 1) problems.push('More than one menu panel is open');
    if (name === 'Courses') await panel.getByRole('link', { name: 'Workplace Fire Safety' }).waitFor();
    await page.waitForTimeout(250); // until it has faded in
    await inspect(page, `menu ${name}`);
    for (const href of await panel.locator('a').evaluateAll((all) => all.map((a) => a.getAttribute('href')))) links.add(href);
  }
  await page.screenshot({ path: `${shots}/menu.png` });
  await page.keyboard.press('Escape');
  if (await panel.count() || await page.evaluate(() => document.activeElement.textContent) !== 'Help') problems.push('Escape does not close the menu and return to its button');
  await page.setViewportSize({ width: 375, height: 850 });
  await button(page, 'Open menu').click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await button(drawer, 'Partners').click();
  await page.waitForTimeout(300);
  await inspect(page, 'menu on a phone');
  await drawer.getByRole('link', { name: 'Fees' }).click();
  await page.waitForURL(/partners\/fees/);
  if (await drawer.count()) problems.push('The drawer stays open after a link');
  await page.setViewportSize({ width: 1280, height: 850 });
  for (const href of links) {
    await page.goto(URL_ + href);
    if (/not found/i.test(await page.locator('h1').first().textContent())) problems.push(`Dead link in the menu or footer: ${href}`);
  }
  const map = await (await fetch(`${URL_}/sitemap.xml`)).text();
  if (!map.includes(`${URL_}/courses/workplace-fire-safety</loc>`)) problems.push('The sitemap lacks the published course');
}

async function journey() {
  const admin = await session('admin'); const partner = await session('partner'); const student = await session('student');
  await signIn(admin, 'admin@example.test');
  step('admin creates a course');
  await admin.goto(`${URL_}/admin/courses/new`);
  await admin.getByLabel('Title').first().fill('Workplace Fire Safety');
  await admin.getByLabel('Code').fill('FIRE-101');
  await admin.getByLabel('Short summary').fill('Prevent, detect and respond to fires at work.');
  await admin.getByLabel('Duration in hours').fill('12');
  const lesson = async (n, title, type, label, value) => {
    await button(admin, 'Add lesson').click();
    const box = admin.locator('form ol > li').nth(n);
    await box.getByLabel('Title').fill(title);
    await box.getByLabel('Type').selectOption(type);
    await box.getByLabel(label, { exact: true }).fill(value);
    return box;
  };
  const first = await lesson(0, 'Fire triangle', 'text', 'Text', 'Heat, fuel and oxygen are needed for a fire.');
  await button(first, 'Add question').click();
  await first.getByLabel('Question', { exact: true }).fill('What does a fire need besides heat and fuel?');
  for (const [i, t] of ['Water', 'Oxygen', 'Sand'].entries()) await first.getByLabel(`Question 1: answer ${i + 1}`, { exact: true }).fill(t);
  await first.getByLabel('Question 1: answer 2 is right').check();
  await lesson(1, 'Escape routes', 'text', 'Text', 'Know two ways out of every room.');
  const video = await lesson(2, 'Using an extinguisher', 'video', 'Link', 'https://example.test/film.mp4');
  await video.getByText('This video cannot be tracked.').waitFor();
  await video.getByLabel('Link').fill('https://youtu.be/abcdefghijk?si=share');
  await video.getByText('Length: 0:20.').waitFor();
  for (const rule of ['Videos must be watched', 'Lessons in order', 'Minimum reading time']) if (!await admin.getByLabel(rule).isChecked()) problems.push(`"${rule}" is off for a new course`);
  await inspect(admin, 'new course');
  await admin.getByLabel('Expert', { exact: true }).check();
  await admin.getByLabel('Published').check();
  await button(admin, 'Create course').click();
  await admin.waitForURL(/courses\/[a-f0-9]{24}/);
  const courseId = admin.url().split('/').pop();

  step('admin creates and publishes an exam');
  await admin.goto(`${URL_}/admin/exams`);
  await button(admin, 'Add exam').click();
  await admin.getByRole('dialog').getByLabel('Course', { exact: true }).selectOption({ label: 'Workplace Fire Safety' });
  await admin.getByRole('textbox', { name: 'Title' }).fill('Expert examination');
  await admin.getByLabel('Questions per attempt').fill('1');
  await admin.getByRole('dialog').getByRole('button', { name: 'Add exam' }).click();
  await admin.waitForURL(/exams\/[a-f0-9]{24}/);
  await button(admin, 'Add question').click();
  await admin.getByRole('textbox', { name: 'Question', exact: true }).fill('Which extinguisher suits electrical fires?');
  for (const [i, t] of ['CO2', 'Water', 'Foam', 'Sand'].entries()) await admin.getByLabel(`Option ${i + 1}`, { exact: true }).fill(t);
  await admin.getByLabel('Option 1 is correct').check();
  await admin.getByRole('dialog').getByRole('button', { name: 'Add question' }).click();
  await button(admin, 'Publish').click();
  await admin.getByText('Exam published').waitFor();
  await admin.goto(`${URL_}/admin/courses/${courseId}`);
  await admin.getByLabel('Expert certificate: exam to pass').selectOption({ label: 'Expert examination' });
  await button(admin, 'Save changes').click();
  await admin.getByText('Course saved').waitFor();

  step('admin sets prices');
  await admin.goto(`${URL_}/admin/pricing`);
  for (const [kind, name, value] of [['certificate_fee', 'Certificate fee', '500'], ['tax', 'GST', '18']]) {
    await button(admin, 'Add price').first().click();
    const d = admin.getByRole('dialog');
    await d.getByLabel('Kind').selectOption(kind);
    await d.getByLabel('Name').fill(name);
    await d.getByLabel(kind === 'tax' ? 'Percentage' : 'Amount in rupees', { exact: true }).fill(value);
    await d.getByRole('button', { name: 'Add price' }).click();
    await d.waitFor({ state: 'detached' });
  }

  step('partner applies, is approved and uploads students');
  await partner.goto(`${URL_}/partners/register`);
  for (const [l, v] of [['Organization name', 'Northside College'], ['Contact person', 'Ravi Menon'], ['Phone', '9876543210'], ['Address', '12 College Road, Pune'], ['Email', 'ravi@example.test'], ['Password', PASS]]) await partner.getByLabel(l).fill(v);
  await partner.getByLabel('Organization type').selectOption('College or university');
  await partner.getByLabel('Country').selectOption('IN');
  const paper = { name: 'paper.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 sample') };
  await partner.getByLabel('Proof of registration').setInputFiles(paper);
  await partner.getByLabel('Business PAN card').setInputFiles(paper);
  await button(partner, 'Send application').click();
  await partner.getByText('Application received').waitFor();
  await admin.goto(`${URL_}/admin/partners?status=pending`);
  await admin.getByRole('link', { name: 'Northside College' }).click();
  await admin.getByText('Business PAN card').waitFor();
  await button(admin, 'Approve').click();
  await button(admin, 'Approve partner').click();
  await admin.getByText('Active', { exact: true }).waitFor();
  await signIn(partner, 'ravi@example.test');
  await partner.goto(`${URL_}/partner/upload`);
  const rows = [['Student Name', 'Email', 'Phone', 'Course', 'Certificate Type'], ['Ananya Venkataraman', 'ananya@example.test', '9876500001', 'FIRE-101', 'Completion'], ['Ananya Venkataraman', 'ananya@example.test', '9876500001', 'FIRE-101', 'Expert'], ['Bad Row', 'not-an-email', '', 'Unknown', 'Gold']];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'S');
  await partner.locator('input[type=file]').setInputFiles({ name: 'batch-1.xlsx', mimeType: 'application/octet-stream', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) });
  await button(partner, 'Check file').click();
  await partner.waitForURL(/uploads\//);
  await partner.getByText('Email is not valid').waitFor();
  await partner.screenshot({ path: `${shots}/upload-preview.png`, fullPage: true });
  await button(partner, 'Import 2 rows').click();
  await partner.waitForURL(/payments\//);
  const orderUrl = partner.url();
  await partner.getByRole('button', { name: /^Pay/ }).click();
  await partner.getByText('Online payment is not set up yet').waitFor();

  step('admin records the bank transfer');
  await admin.goto(orderUrl.replace('/partner/', '/admin/'));
  await button(admin, 'Record payment').click();
  await admin.getByLabel('Payment reference').fill('NEFT 0042');
  await admin.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await admin.getByText('Successful', { exact: true }).waitFor();

  step('student sets a password, studies and passes the exam');
  const link = await until(() => /to ananya@example\.test[\s\S]*?(http:\S+reset-password\S+)/.exec(log)?.[1], 'invite email');
  await student.goto(link);
  await student.getByLabel('New password', { exact: true }).fill(PASS);
  await student.getByLabel('Repeat new password').fill(PASS);
  await button(student, 'Save password').click();
  await student.getByText('You can sign in now').waitFor();
  await signIn(student, 'ananya@example.test');
  await student.goto(`${URL_}/student/courses`);
  await student.getByRole('link', { name: 'Open course' }).click();
  await lessons(student);
  await student.goto(`${URL_}/student/exams`);
  await button(student, 'Read instructions').click();
  await button(student, 'Start exam').click();
  await student.getByLabel('CO2').check();
  await student.screenshot({ path: `${shots}/exam.png` });
  await button(student, 'Finish exam').click();
  await student.getByRole('dialog').getByRole('button', { name: 'Finish exam' }).click();
  await student.getByText('100%').waitFor();
  await student.goto(`${URL_}/student/certificates`);
  await student.getByText('Expert certificate').waitFor();
  const [file] = await Promise.all([student.waitForEvent('download'), button(student, 'Download PDF').first().click()]);
  await file.saveAs(`${shots}/certificate.pdf`);
  const id = (await student.locator('dd').first().textContent()).trim();

  step('anyone verifies it, admin revokes it');
  const visitor = await session('visitor');
  await visitor.goto(URL_);
  await visitor.getByLabel('Certificate ID').fill(id.toLowerCase());
  await button(visitor, 'Verify certificate').click();
  await visitor.getByText('Certificate Verified Successfully').waitFor();
  await visitor.screenshot({ path: `${shots}/verify-valid.png`, fullPage: true });
  const html = await (await fetch(`${URL_}/verify/${id}`)).text();
  if (!html.includes('og:title') || html.includes('Ananya')) problems.push('Link preview tags are missing or expose the student name');
  await visitor.goto(`${URL_}/contact?type=demo`);
  await visitor.getByLabel('Full name').fill('Meera Shah');
  await visitor.getByLabel('Email').fill('meera@example.test');
  await visitor.getByLabel('Message').fill('We train about 200 people a year.');
  await button(visitor, 'Request demo').click();
  await visitor.getByText('We received your enquiry').waitFor();
  await admin.goto(`${URL_}/admin/leads`);
  await button(admin, 'Meera Shah').click();
  await admin.getByRole('dialog').getByLabel('Status').selectOption('contacted');
  await admin.getByLabel('Add a note').fill('Called, wants pricing.');
  await button(admin, 'Save changes').click();
  await admin.getByText('Status: new to contacted').waitFor();
  await admin.screenshot({ path: `${shots}/lead.png` });
  await admin.goto(`${URL_}/admin/certificates`);
  await admin.getByRole('link', { name: id }).click();
  await button(admin, 'Revoke').click();
  await admin.getByLabel('Reason').fill('Test revocation');
  await button(admin, 'Revoke certificate').click();
  await admin.getByText('Revoked', { exact: true }).first().waitFor();
  await visitor.goto(`${URL_}/verify/${id}`);
  await visitor.getByText('Certificate Revoked').waitFor();
  if (await visitor.getByText('Ananya').count()) problems.push('Revoked page exposes the student name');

  await documentation(student);
  await siteMenu(visitor);

  step('admin switches on a legal page');
  await visitor.goto(`${URL_}/privacy`);
  await visitor.getByRole('heading', { name: 'Page not found' }).waitFor();
  await admin.goto(`${URL_}/admin/settings`);
  const legal = admin.locator('details', { hasText: 'Privacy policy' });
  await legal.locator('summary').click();
  if (await legal.getByLabel('Show on the website').isEnabled()) problems.push('A draft with open places can be switched on');
  const legalText = legal.getByRole('textbox');
  await legalText.fill((await legalText.inputValue()).replaceAll(/\[[^\]]+\]/g, 'Sample'));
  await legal.getByLabel('Show on the website').check();
  await button(legal, 'Save privacy policy').click();
  await admin.getByText('Saved. The page is on the website.').waitFor();
  await visitor.goto(URL_);
  await visitor.locator('footer').getByRole('link', { name: 'Privacy' }).click();
  await visitor.getByRole('heading', { name: 'Who is responsible' }).waitFor();

  step('admin adds a logo and a browser icon, and makes the logo larger');
  const picture = { name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') };
  await admin.goto(`${URL_}/admin/settings`);
  await admin.getByLabel('Upload logo').setInputFiles(picture);
  await admin.getByLabel('Replace logo').waitFor();
  await admin.getByLabel('Upload icon').setInputFiles(picture);
  await admin.getByLabel('Replace icon').waitFor();
  await admin.locator('link[rel=icon][href^="/api/favicon?v="]').waitFor({ state: 'attached' });
  await button(admin, 'Larger: size on the website').click();
  await button(admin, 'Save sizes').click();
  await admin.getByText('Settings saved').waitFor();
  await admin.reload();
  if (await admin.getByRole('slider', { name: /^Size on the website/ }).inputValue() !== '105') problems.push('The logo size was not kept');

  // The page may show other links before its rows arrive, so wait for the kind of link we want.
  const at = async (page, route, re) => {
    await page.goto(URL_ + route);
    const link = await page.waitForFunction((source) => [...document.querySelectorAll('main a')].map((l) => l.getAttribute('href')).find((h) => new RegExp(source).test(h)), re.source);
    return link.jsonValue();
  };
  const detail = [await at(admin, '/admin/students', /students\/\w{24}$/), await at(admin, '/admin/partners', /partners\/\w{24}$/), await at(admin, '/admin/exams', /exams\/\w{24}$/), await at(admin, '/admin/certificates', /certificates\/\w{24}$/), `/admin/courses/${courseId}`, new URL(orderUrl).pathname.replace('partner', 'admin')];
  return {
    admin: { page: admin, routes: ['dashboard', 'students', 'partners', 'courses', `courses/${courseId}?tab=students`, 'exams', 'exams?tab=results', 'certificates', 'certificates?tab=templates', 'certificates?tab=log', 'pricing', 'payments', 'leads', ...['certificates-by-course', 'partners', 'revenue', 'leads', 'growth'].map((r) => `reports?report=${r}`), 'settings', 'settings?tab=staff', 'settings?tab=audit', 'settings?tab=security', 'scheduled-reports', 'scheduled-reports/new'].map((r) => `/admin/${r}`).concat(detail, '/search?q=ananya', '/notifications') },
    partner: { page: partner, routes: ['dashboard', 'upload', 'uploads', 'students', 'payments', 'certificates', 'profile', 'scheduled-reports', 'scheduled-reports/new'].map((r) => `/partner/${r}`).concat('/search?q=ananya', '/notifications', new URL(orderUrl).pathname, await at(partner, '/partner/uploads', /uploads\/\w{24}$/)) },
    student: { page: student, routes: ['dashboard', 'courses', 'exams', 'results', 'certificates', 'profile'].map((r) => `/student/${r}`).concat('/search?q=safety', '/notifications', await at(student, '/student/courses', /courses\/\w{24}$/)) },
    visitor: { page: visitor, routes: [...SITE_PAGES, '/courses/workplace-fire-safety', '/verify/CERT-2026-NOPE0000', '/privacy', '/login', '/register', '/forgot-password', '/reset-password', '/nowhere'] },
  };
}

/** Opens screens at one size: no console errors, sideways scrolling, endless loading or accessibility faults. */
async function check(name, page, route, [size, width, theme]) {
  await page.setViewportSize({ width, height: 850 });
  await page.evaluate((t) => localStorage.setItem('cert.display', JSON.stringify({ theme: t })), theme);
  await page.goto(URL_ + route, { waitUntil: 'networkidle' });
  await page.locator('[aria-label^=Loading]').first().waitFor({ state: 'detached' }).catch(() => problems.push(`${route}: still loading`));
  if (await page.evaluate(() => document.documentElement.dataset.theme) !== theme) problems.push(`${route}: not shown in ${theme}`);
  if (await page.getByText(/This could not be loaded|You do not have access to this|It may have been deleted/).count()) problems.push(`${route}: error state`);
  await inspect(page, `${route} (${size}, ${theme})`);
  await page.screenshot({ path: `${shots}/${name}${route.replace(/[a-f0-9]{24}/, 'detail').replace(/\W+/g, '-')}-${size}.png`, fullPage: true });
  checked += 1;
}
let checked = 0;
/** Tabs of one login share the saved theme, so they all finish one size before starting the next. */
async function crawl(name, { page, routes }, tabs) {
  const pages = [page];
  while (pages.length < tabs) { const p = await page.context().newPage(); p.setDefaultTimeout(7_000); watch(p, name); await p.goto(URL_); pages.push(p); }
  for (const view of [['desktop', 1280, 'light'], ['phone', 375, 'dark']]) {
    const queue = [...routes];
    await Promise.all(pages.map(async (p) => { while (queue.length) await check(name, p, queue.shift(), view); }));
  }
}
let failed = null;
try {
  const all = async () => {
    const roles = await journey();
    step('opening every screen');
    await Promise.all(Object.entries(roles).map(([n, r]) => crawl(n, r, { admin: 3, visitor: 2 }[n] ?? 1)));
    const expected = Object.values(roles).reduce((n, r) => n + r.routes.length * 2, 0);
    if (checked !== expected) throw new Error(`Checked ${checked} of ${expected} screens`);
    step(`${checked} screens checked in ${Math.round(performance.now() / 1000)} s`);
  };
  // A limit of its own, so a slow run still stops its server and database.
  await Promise.race([all(), new Promise((_, reject) => { setTimeout(() => reject(new Error('Took longer than 8 minutes')), 480_000).unref(); })]);
} catch (err) {
  failed = err;
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${shots}/failure-${browser.contexts().indexOf(c)}.png` }).catch(() => {});
}
if (failed) console.error(failed);
await browser.close();
server.kill();
// A slow database must not hide the result.
await mongo.stop().catch((e) => console.error(e.message));
fs.rmSync(storage, { recursive: true, force: true });
console.log(problems.length ? `\n${problems.length} problems:\n${[...new Set(problems)].join('\n')}` : failed ? '\nStopped early, so the rest was not checked' : '\nNo problems found');
process.exit(failed || problems.length ? 1 : 0);
