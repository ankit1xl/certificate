/* featureos:scheduled-reports-module@1.0.8 */
import env from '../../config/env.js';
import ReportSend from '../../models/ReportSend.js';
import ScheduledReport from '../../models/ScheduledReport.js';
import User from '../../models/User.js';
import AppError, { isDuplicateKey } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { background } from '../../utils/background.js';
import { randomToken, sha256 } from '../../utils/crypto.js';
import { sendNow } from '../emailService.js';
import { readFile, removeFile, saveFile } from '../storageService.js';
import { askWaiting, mailCap, standingOf, standings, takeMail, tooMany } from './consent.js';
import { buildEmail } from './email.js';
import { buildModel } from './model.js';
import { buildPdf } from './pdf.js';
import { lastSlot, nextRuns, periodFor } from './schedule.js';
import { boardNeeds, ownerCaller } from './scope.js';
import { GROUPS } from './sections.js';
import { CRASHED, GONE, mailProblem, overLimit, WAITING } from './words.js';
import { buildWorkbook } from './workbook.js';

const LEASE = 10 * 60_000;
const LATE = 10 * 60_000;
export const MAX_ATTACH = 15 * 1024 * 1024;
export const pageUrl = (token) => `${env.APP_URL}/r/${token}`;
const reportsPath = (partner) => (partner ? '/partner/scheduled-reports' : '/admin/scheduled-reports');

/** The part of a model that the email and the shared page need: figures and explanations, no records. */
function freeze(model) {
  const part = ({ tables, ...s }) => ({ ...s, columns: (tables ?? []).flatMap((t) => t.columns.map(({ label, note }) => ({ label, note }))).filter((c, i, all) => all.findIndex((x) => x.label === c.label) === i) });
  const { board, login, sections, sheets, ...rest } = model;
  return { ...rest, sections: sections.map(part), sheets: sheets.map(part), login: login && { count: login.count, window: login.window, sentence: login.sentence, about: login.about, notes: login.notes }, board: board && { standing: board.standing, funnel: board.funnel, tiles: board.tiles.map(({ label, figure, counts, formula }) => ({ label, figure, counts, formula })) } };
}
export async function buildFiles(model) {
  const [pdf, xlsx] = await Promise.all([model.files.pdf ? buildPdf(model, GROUPS).then((r) => r.buffer) : null, model.files.xlsx ? buildWorkbook(model) : null]);
  return { pdf, xlsx };
}
async function firstName(email) {
  const user = await User.findOne({ email, deletedAt: null }).select('name').lean();
  return user?.name?.trim().split(/\s+/)[0] ?? null;
}
const TYPES = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const attachments = (model, files) => ['pdf', 'xlsx'].filter((k) => files[k]).map((k) => ({ filename: model.fileNames[k], content: files[k], contentType: TYPES[k] }));
const small = (files) => ['pdf', 'xlsx'].reduce((s, k) => s + (files[k]?.length ?? 0), 0) <= MAX_ATTACH;

/** A test goes to one person, is never stored and never counts as a run. */
export async function sendTest(report, caller, owner) {
  const model = await buildModel(report, caller, { test: true });
  if (!(await takeMail(caller.partner?._id))) throw tooMany(caller.partner);
  const files = await buildFiles(model); const attached = small(files);
  const mail = buildEmail(model, GROUPS, { test: true, name: caller.user.name.trim().split(/\s+/)[0], owner, attached, reportsPath: reportsPath(caller.partner) });
  const result = await sendNow({ to: caller.user.email, ...mail, attachments: attached ? attachments(model, files) : [] });
  if (result.error) console.error('Test report was not sent:', result.error);
  return { ...result, to: caller.user.email, subject: mail.subject };
}

const finish = async (send, status, reason) => {
  const done = await ReportSend.findByIdAndUpdate(send._id, { $set: { status, reason, finishedAt: new Date() }, $unset: { leaseUntil: 1 } }, { returnDocument: 'after' });
  await ScheduledReport.updateOne({ _id: send.report }, { $set: { lastSend: send._id } });
  return done;
};

/** The end of a send that reached nobody, because nobody may be mailed. */
const nobody = (send, recipients) => (recipients.some((r) => r.status === 'waiting') ? finish(send, 'skipped', WAITING) : finish(send, 'stopped', 'Everyone on the list has stopped these emails.'));

/** Emails everyone still pending. Safe to call again after a crash: nobody already tried is mailed twice. */
async function mailPending(send) {
  // The report or its owner's access may have gone since the files were made.
  const report = await ScheduledReport.findById(send.report).lean();
  if (!report || (await ownerCaller(report)).blocked) await ReportSend.updateOne({ _id: send._id }, { $set: { 'recipients.$[r].status': 'failed', 'recipients.$[r].problem': GONE } }, { arrayFilters: [{ 'r.status': 'pending' }] });
  else await mailEach(send);
  const after = await ReportSend.findById(send._id).lean(); const n = (s) => after.recipients.filter((r) => r.status === s).length;
  const tried = after.recipients.filter((r) => !['stopped', 'waiting'].includes(r.status));
  if (!tried.length) return nobody(send, after.recipients);
  if (n('not_configured') === tried.length) return finish(send, 'not_configured', 'No mail server is set up, so no email left. The report and its files are kept here.');
  const problems = [...new Set(tried.map((r) => r.problem).filter(Boolean))].map((p) => p.replace('this address', 'an address'));
  return finish(send, n('sent') === tried.length ? 'sent' : n('sent') ? 'partial' : 'failed', problems.join(' ') || undefined);
}
async function mailEach(send) {
  const { snapshot: model } = await ReportSend.findById(send._id).select('+snapshot').lean();
  const files = { pdf: send.files?.pdf?.key ? await readFile(send.files.pdf.key) : null, xlsx: send.files?.xlsx?.key ? await readFile(send.files.xlsx.key) : null };
  const attached = small(files);
  for (const r of send.recipients.filter((x) => x.status === 'pending')) {
    const set = (status, problem) => ReportSend.updateOne({ _id: send._id, recipients: { $elemMatch: { email: r.email, status: 'pending' } } }, { $set: { 'recipients.$.status': status, ...(problem && { 'recipients.$.problem': problem }) } });
    // Asked again here: somebody may have stopped while the others were being mailed.
    const standing = await standingOf(send.partner, r.email);
    if (standing !== 'ok') { await set(standing); continue; }
    if (!(await takeMail(send.partner))) { await set('failed', overLimit(mailCap(send.partner))); continue; }
    const token = randomToken();
    const claimed = await ReportSend.updateOne({ _id: send._id, recipients: { $elemMatch: { email: r.email, status: 'pending' } } }, { $set: { 'recipients.$.status': 'sending', 'recipients.$.tokenHash': sha256(token), leaseUntil: new Date(Date.now() + LEASE) } });
    if (!claimed.modifiedCount) continue;
    const stopUrl = `${pageUrl(token)}/stop`;
    const mail = buildEmail(model, GROUPS, { name: await firstName(r.email), owner: send.ownerName || 'An admin', openUrl: pageUrl(token), stopUrl, attached, reportsPath: reportsPath(send.partner) });
    // One-click stop: mail programs send a POST; opening the address in a browser only shows the question.
    const headers = { 'List-Unsubscribe': `<${env.APP_URL}/api/report-links/${token}/stop>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
    const result = await sendNow({ to: r.email, ...mail, headers, attachments: attached ? attachments(model, files) : [] });
    await ReportSend.updateOne({ _id: send._id, 'recipients.email': r.email }, { $set: { 'recipients.$.status': result.status, 'recipients.$.at': new Date(), ...(result.error && { 'recipients.$.error': result.error, 'recipients.$.problem': mailProblem(result.error) }) } });
    if (result.error) console.error(`Scheduled report ${send.report}: an email was not sent:`, result.error);
  }
}

async function prepareAndMail(send, report, caller) {
  const saved = [];
  try {
    const at = send.scheduledFor ?? send.createdAt;
    const model = await buildModel(report, caller, { at, madeAt: new Date() });
    await ReportSend.updateOne({ _id: send._id }, { $set: { subject: model.subject, needs: boardNeeds(caller), period: { from: model.period.from, to: model.period.to, label: model.period.label } } });
    if (model.noPartners) return finish(send, 'skipped', 'Every partner chosen for this report is gone, so there was nothing to send.');
    if (!model.sections.length && !model.sheets.length && !model.login) return finish(send, 'skipped', 'None of this report\'s parts can be used any more. Edit the report and choose at least one.');
    if (!send.recipients.some((r) => r.status === 'pending')) return nobody(send, send.recipients);
    if (model.empty && report.skipWhenEmpty) return finish(send, 'skipped', `Nothing happened in ${model.period.label}, and this report is set not to send when it is empty.`);
    const built = await buildFiles(model); const files = {};
    for (const k of ['pdf', 'xlsx']) {
      if (!built[k]) continue;
      const key = `reports/${send._id}/report.${k}`; saved.push(key);
      files[k] = { name: model.fileNames[k], size: built[k].length, key: await saveFile(key, built[k]) };
    }
    const ready = await ReportSend.findByIdAndUpdate(send._id, { $set: { files, snapshot: freeze(model), leaseUntil: new Date(Date.now() + LEASE) } }, { returnDocument: 'after' }).lean();
    saved.length = 0;
    return await mailPending(ready);
  } catch (err) {
    console.error(`Scheduled report ${send.report} failed:`, err.message);
    for (const key of saved) await removeFile(key).catch(() => {}); // nothing points at them
    return finish(send, 'failed', err instanceof AppError ? err.message : 'The report could not be made. Try again, and tell the people who run this product if it happens twice.');
  }
}

/** Runs one report. For a scheduled run the insert below is the claim, so only one caller per period gets past it. */
export async function runReport(report, { kind, at = new Date(), late = false, ctx, onClaim } = {}) {
  const caller = await ownerCaller(report);
  const standing = await standings([report]);
  const period = periodFor(report.schedule, at);
  let send;
  try {
    send = await ReportSend.create({
      report: report._id, reportName: report.name, partner: report.partner, owner: report.owner, ownerName: caller.user?.name ?? 'An admin', sections: [...report.sections, ...(report.loginHistory ? ['login-history'] : [])], kind, scheduledFor: at, late, leaseUntil: new Date(Date.now() + LEASE),
      periodKey: kind === 'scheduled' ? period.key : `manual:${randomToken(9)}`, period: { from: period.from, to: period.to, label: period.label }, recipients: report.recipients.map((email) => ({ email, status: { ok: 'pending' }[standing(report, email).state] ?? standing(report, email).state })),
    });
  } catch (err) {
    if (isDuplicateKey(err)) { await onClaim?.(); return null; }
    throw err;
  }
  await onClaim?.();
  if (caller.blocked) {
    await ScheduledReport.updateOne({ _id: report._id }, { $set: { state: 'off', blockedReason: caller.blocked } });
    return finish(send, 'skipped', caller.blocked);
  }
  if (report.partner) background(`Confirmation emails of report ${report._id}`, () => askWaiting(report, { again: kind === 'manual' }));
  const done = await prepareAndMail(send, report, caller);
  await audit(ctx, 'report.sent', 'ScheduledReport', report._id, { summary: `${report.name}: ${done.status} (${period.label})` });
  return done;
}

/** Picks up sends a crash left behind. An address that was mid-send is not tried again, because it may have arrived. */
async function recover(now) {
  for (let i = 0; i < 20; i += 1) {
    const send = await ReportSend.findOneAndUpdate({ status: 'sending', leaseUntil: { $lt: now } }, { $set: { leaseUntil: new Date(Date.now() + LEASE) } }, { returnDocument: 'after' }).select('+snapshot').lean();
    if (!send) return;
    await ReportSend.updateOne({ _id: send._id }, { $set: { 'recipients.$[r].status': 'failed', 'recipients.$[r].problem': CRASHED } }, { arrayFilters: [{ 'r.status': 'sending' }] });
    const current = await ReportSend.findById(send._id).lean();
    if (send.snapshot) { await mailPending(current); continue; }
    const report = await ScheduledReport.findById(send.report).lean(); const caller = report && await ownerCaller(report);
    if (!report || caller.blocked) await finish(send, 'skipped', caller?.blocked ?? 'The report was deleted before it was sent.');
    else await prepareAndMail(current, report, caller);
  }
}
/** Runs every minute. After downtime only the latest missed send goes out, marked late. */
export async function sweep(now = new Date()) {
  await recover(now);
  const due = await ScheduledReport.find({ state: 'on', nextRunAt: { $lte: now } }).sort({ nextRunAt: 1 }).limit(50).lean();
  for (const report of due) {
    const slot = lastSlot(report.schedule, now) ?? report.nextRunAt;
    const advance = () => ScheduledReport.updateOne({ _id: report._id, nextRunAt: report.nextRunAt }, { $set: { nextRunAt: nextRuns(report.schedule, now, 1)[0] } });
    try { await runReport(report, { kind: 'scheduled', at: slot, late: now - slot > LATE, onClaim: advance }); } catch (err) { console.error(`Scheduled report "${report.name}" could not run:`, err.message); }
  }
}
