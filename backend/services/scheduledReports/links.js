/* featureos:scheduled-reports-module@1.0.8 */
// The no-sign-in page behind one email. The token opens one send, for one address, for a limited time.
import env from '../../config/env.js';
import ReportSend from '../../models/ReportSend.js';
import ScheduledReport from '../../models/ScheduledReport.js';
import Setting from '../../models/Setting.js';
import User from '../../models/User.js';
import AppError from '../../utils/AppError.js';
import { sha256 } from '../../utils/crypto.js';
import { readFile, removeFile } from '../storageService.js';
import { activePartner, resumeFor, standings, stopFor } from './consent.js';
import { tileGroups } from './email.js';
import { dateLabel } from './schedule.js';
import { pageUrl } from './send.js';
import { GROUPS } from './sections.js';
import { viewFile } from './workbook.js';

export const LINK_DAYS = 30;
export const PAGE_LOGIN_ROWS = 2000;
const unknown = () => new AppError(404, 'This link does not work. Check that you copied all of it from the email.', { code: 'LINK_UNKNOWN' });

async function find(token, { any = false } = {}) {
  const tokenHash = sha256(token);
  const send = await ReportSend.findOne({ 'recipients.tokenHash': tokenHash }).select('+snapshot').lean();
  const recipient = send?.recipients.find((r) => r.tokenHash === tokenHash);
  // Only an address the email really reached has a working link. Stopping needs less: the email may have arrived all the same.
  if (!recipient || (!any && recipient.status !== 'sent')) throw unknown();
  return { send, recipient, report: await ScheduledReport.findById(send.report).lean() };
}
const ownerName = async (send) => ((await User.exists({ _id: send.owner, deletedAt: null })) ? send.ownerName : 'An admin');
/** Whose emails a stop is about, as the person reading knows them. */
const senderName = async (send, partner) => (send.partner ? partner?.organizationName ?? 'this organization' : (await Setting.current()).organizationName);
const expiry = (send) => new Date(send.createdAt.getTime() + LINK_DAYS * 86_400_000);
const SAY = {
  deleted: 'This report was deleted, so its links and files no longer open.', inactive: 'The organization that sent this report is no longer active here, so its links and files no longer open.',
  stopped: 'This link was stopped.', removed: 'This address was taken off the list of this report, so its links no longer open.', expired: 'This link has expired.',
};
async function open(token) {
  const found = await find(token); const { send, recipient: { email }, report } = found;
  const partner = send.partner && await activePartner(send.partner); const row = { partner: send.partner, recipients: [email] };
  const stopped = (await standings([row]))(row, email).state === 'stopped';
  const why = !report ? 'deleted' : send.partner && !partner ? 'inactive' : stopped ? 'stopped' : !report.recipients.includes(email) ? 'removed' : expiry(send) < new Date() ? 'expired' : null;
  const sender = await senderName(send, partner);
  if (why) {
    const state = { deleted: 'closed', inactive: 'closed' }[why] ?? why;
    throw new AppError(410, SAY[why], { code: `LINK_${state.toUpperCase()}`, details: { state, stopped, sender, title: send.reportName, sentAt: send.createdAt, days: LINK_DAYS, owner: await ownerName(send), openUrl: `${env.APP_URL}/login` } });
  }
  return { ...found, sender };
}

const views = new Map();
async function workbookOf(send) {
  const id = String(send._id);
  if (!views.has(id)) {
    const buffer = await readFile(send.files.xlsx.key); if (!buffer) return null;
    if (views.size >= 20) views.delete(views.keys().next().value);
    views.set(id, capLogins(await viewFile(buffer)));
  }
  return views.get(id);
}
/** Login history can run to thousands of rows; the page keeps the first ones and the file has them all. */
export function capLogins(view, max = PAGE_LOGIN_ROWS) {
  return { ...view, sheets: view.sheets.map((s) => (s.name === 'Login history' && s.rows.length > max ? { ...s, rows: s.rows.slice(0, max), rowHeights: s.rowHeights.slice(0, max), hiddenRows: s.hiddenRows.filter((r) => r < max), merges: s.merges.filter((m) => m.s.r < max), truncated: true, note: `The first ${max.toLocaleString('en-IN')} rows are shown here. The Excel file has them all.` } : s)) };
}
export function summaryOf(model) {
  return {
    tiles: tileGroups(model, GROUPS).flatMap((g) => g.tiles.map((t) => ({ key: t.key ?? t.label, label: t.label, group: g.caption, figure: t.figure, meaning: t.meaning, sentence: t.sentence, empty: Boolean(t.empty), delta: t.delta ?? null, bad: t.bad ?? 'down', panel: t.panel ?? [['What it is', t.meaning], ['With the numbers', t.formulas[0]], ['Dates', model.period.label]] }))),
    standing: model.board?.standing ?? null, funnel: model.board?.funnel ?? null, glance: (model.board?.tiles ?? []).map((t) => ({ card: t.label, figure: t.figure, counts: t.counts, formula: t.formula })),
  };
}
export const aboutOf = (model) => [...model.sections, ...model.sheets].map((s) => ({ key: s.key, label: s.label, sentence: s.sentence, lines: s.lines, columns: s.columns })).concat(model.login ? [{ key: 'login-history', label: 'Login history', sentence: model.login.sentence, lines: model.login.about, columns: [] }] : []);

export async function readLink(token) {
  const { send, recipient, sender } = await open(token); const model = send.snapshot; const owner = await ownerName(send);
  const file = (k) => (send.files?.[k]?.key ? { name: send.files[k].name, size: send.files[k].size, url: `${env.APP_URL}/api/report-links/${token}/${k}` } : null);
  const view = send.files?.xlsx?.key ? await workbookOf(send) : null;
  return {
    product: model.product, tagline: model.tagline, title: send.reportName, subject: send.subject, period: send.period, covers: model.covers, sentAt: recipient.at, expiresAt: expiry(send), sharedWith: recipient.email, owner, sender, note: model.note ? { from: owner, text: model.note } : null, schedule: model.scheduleLabel,
    sheets: view?.sheets ?? null, images: view?.images ?? [], summary: summaryOf(model), about: aboutOf(model), files: { pdf: file('pdf'), xlsx: file('xlsx') }, stopUrl: `${pageUrl(token)}/stop`, openUrl: `${env.APP_URL}/login`, linkNote: `This link is the key: anyone who has it can read this report without signing in. It stops working on ${dateLabel(expiry(send), model.tz)}.`,
  };
}
export async function readLinkFile(token, kind) {
  const { send } = await open(token); const file = send.files?.[kind]; const buffer = file?.key && await readFile(file.key);
  if (!buffer) throw new AppError(404, 'This report has no such file.', { code: 'NOT_FOUND' });
  return { buffer, filename: file.name };
}
/** Holds for every report of the same sender. It still works after the link has expired or the report is gone. */
async function answer(token, apply) {
  const { send, recipient: { email } } = await find(token, { any: true });
  const changed = await apply(send.partner, email);
  return { title: send.reportName, email, sender: await senderName(send, send.partner && await activePartner(send.partner)), already: !changed };
}
export const stopLink = async (token) => ({ ...(await answer(token, stopFor)), stopped: true });
export const resumeLink = async (token) => ({ ...(await answer(token, resumeFor)), stopped: false });

/** Deletes the files of sends whose links have expired. The row stays, and says so. */
export async function cleanFiles(now = new Date()) {
  const old = await ReportSend.find({ filesRemovedAt: null, status: { $ne: 'sending' }, createdAt: { $lt: new Date(now.getTime() - LINK_DAYS * 86_400_000) } }).select('files').sort({ createdAt: 1 }).limit(500).lean();
  for (const send of old) {
    try {
      for (const k of ['pdf', 'xlsx']) if (send.files?.[k]?.key) await removeFile(send.files[k].key);
      await ReportSend.updateOne({ _id: send._id }, { $set: { filesRemovedAt: now }, $unset: { 'files.pdf.key': 1, 'files.xlsx.key': 1 } });
      views.delete(String(send._id));
    } catch (err) { console.error(`Files of sent report ${send._id} were not deleted:`, err.message); }
  }
}
