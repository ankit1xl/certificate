/* featureos:scheduled-reports-module@1.0.8 */
// Who may be mailed. A partner chooses the words of a report, so nobody but the partner gets one before saying yes.
import env from '../../config/env.js';
import Partner from '../../models/Partner.js';
import ReportAddress from '../../models/ReportAddress.js';
import ReportQuota from '../../models/ReportQuota.js';
import ScheduledReport from '../../models/ScheduledReport.js';
import Setting from '../../models/Setting.js';
import AppError, { isDuplicateKey } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { randomToken, sha256 } from '../../utils/crypto.js';
import { sendNow } from '../emailService.js';
import { buildConfirmEmail } from './email.js';
import { PROJECT_TZ } from './schedule.js';
import { mailProblem, overLimit } from './words.js';

const DAY = 86_400_000;
export const CONFIRM_DAYS = 7;
/** Per sender and day, except `reports`, which is how many a partner can have. */
export const CAPS = { newAddresses: 20, partnerMails: 200, staffMails: 1000, reports: 20 };
export const scopeOf = (partner) => (partner ? `partner:${partner}` : 'platform');

// ---- daily limits ----
const quotaId = (scopeKey, kind) => `${scopeKey}:${kind}:${new Intl.DateTimeFormat('en-CA', { timeZone: PROJECT_TZ }).format(new Date())}`;
/** Takes n or nothing, in one step. A full counter does not match, so the upsert runs into its own key. */
async function take(scopeKey, kind, n, limit, retry = true) {
  if (n > limit) return false;
  try {
    await ReportQuota.updateOne({ _id: quotaId(scopeKey, kind), used: { $lte: limit - n } }, { $inc: { used: n }, $setOnInsert: { expiresAt: new Date(Date.now() + 3 * DAY) } }, { upsert: true });
    return true;
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    return retry ? take(scopeKey, kind, n, limit, false) : false; // the first two of a day may collide
  }
}
const used = async (scopeKey, kind) => (await ReportQuota.findById(quotaId(scopeKey, kind)).lean())?.used ?? 0;
export const mailCap = (partner) => (partner ? CAPS.partnerMails : CAPS.staffMails);
export const takeMail = (partner) => take(scopeOf(partner), 'mail', 1, mailCap(partner));
export const tooMany = (partner) => new AppError(429, overLimit(mailCap(partner)), { code: 'DAILY_LIMIT' });
export const mailsLeft = async (partner) => Math.max(0, mailCap(partner) - await used(scopeOf(partner), 'mail'));

// ---- what each person said ----
/** The partner with its account address, or null when it may no longer use the product. */
export async function activePartner(id) {
  const partner = await Partner.findOne({ _id: id, status: 'active' }).populate('user', 'email isActive deletedAt').lean();
  return partner?.user?.isActive && !partner.user.deletedAt ? partner : null;
}
/** Reports used to keep their own list of people who stopped. Those answers now count for the whole sender. */
export async function adoptOldStops(scopeKeys) {
  const old = await ScheduledReport.find({ scopeKey: { $in: scopeKeys }, 'stopped.0': { $exists: true } }).select('scopeKey partner stopped').lean();
  for (const r of old) {
    for (const s of r.stopped) await ReportAddress.updateOne({ scopeKey: r.scopeKey, email: s.email }, { $set: { stoppedAt: s.at ?? new Date() }, $setOnInsert: { partner: r.partner } }, { upsert: true });
    await ScheduledReport.updateOne({ _id: r._id }, { $set: { stopped: [] } });
  }
}
/** rows: [{ partner, recipients: [email] }] -> (row, email) => { state: ok | waiting | stopped, ... } */
export async function standings(rows) {
  const scopes = [...new Set(rows.map((r) => scopeOf(r.partner)))];
  await adoptOldStops(scopes);
  const [said, partners] = await Promise.all([
    ReportAddress.find({ scopeKey: { $in: scopes }, email: { $in: rows.flatMap((r) => r.recipients) } }).lean(),
    Partner.find({ _id: { $in: rows.map((r) => r.partner).filter(Boolean) } }).select('user').populate('user', 'email').lean(),
  ]);
  const by = new Map(said.map((a) => [`${a.scopeKey} ${a.email}`, a])); const own = new Map(partners.map((p) => [String(p._id), p.user?.email]));
  return (row, email) => {
    const a = by.get(`${scopeOf(row.partner)} ${email}`);
    const free = !row.partner || a?.confirmedAt || own.get(String(row.partner)) === email;
    return { state: a?.stoppedAt ? 'stopped' : free ? 'ok' : 'waiting', at: a?.stoppedAt ?? null, askedAt: a?.askedAt ?? null, problem: a?.problem ?? null };
  };
}
export const standingOf = async (partner, email) => { const row = { partner, recipients: [email] }; return (await standings([row]))(row, email).state; };

/** Counts the addresses this partner never used before against today's limit, all of them or none. */
export async function admit(partner, emails) {
  const scopeKey = scopeOf(partner); const known = new Set(await ReportAddress.distinct('email', { scopeKey, email: { $in: emails } }));
  const own = (await Partner.findById(partner).populate('user', 'email').lean())?.user?.email;
  const fresh = emails.filter((e) => e !== own && !known.has(e));
  if (!fresh.length) return;
  if (!(await take(scopeKey, 'new', fresh.length, CAPS.newAddresses))) {
    const left = Math.max(0, CAPS.newAddresses - await used(scopeKey, 'new'));
    const message = `You can add ${CAPS.newAddresses} new addresses a day, and ${left ? `${left} ${left === 1 ? 'is' : 'are'} left today` : 'none are left today'}. This list has ${fresh.length} new. Take some off, or add them tomorrow.`;
    throw new AppError(422, message, { code: 'VALIDATION', details: { recipients: message } });
  }
  await ReportAddress.insertMany(fresh.map((email) => ({ scopeKey, partner, email })), { ordered: false }).catch((err) => { if (!isDuplicateKey(err)) throw err; });
}

/** A name the partner wrote goes into an email to a stranger, so it may not carry a web address. */
const safeName = (name) => name.replace(/https?:/gi, ' ').replace(/[^\p{L}\p{M}\p{N} &'(),.-]+/gu, ' ').replace(/\.(?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'An organization';
// The connection never got as far as the message, so it cannot have arrived and may be tried again.
const NEVER_LEFT = /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|getaddrinfo|invalid login|authenticat/i;

/** One fixed email to each address that has not answered. `again` also asks those last asked more than a week ago. */
export async function askWaiting({ partner, recipients }, { again = false } = {}) {
  const place = partner && await activePartner(partner); if (!place) return;
  const row = { partner, recipients }; const standing = await standings([row]);
  const waiting = recipients.filter((e) => standing(row, e).state === 'waiting');
  if (!waiting.length) return;
  // Reports saved before this rule have addresses that were never counted. Past the limit they wait for another day.
  await admit(partner, waiting).catch((err) => { if (!(err instanceof AppError)) throw err; });
  const scopeKey = scopeOf(partner); const { organizationName: product } = await Setting.current();
  for (const email of waiting) {
    const now = new Date(); const token = `confirm-${randomToken()}`;
    const claimed = await ReportAddress.findOneAndUpdate(
      { scopeKey, email, confirmedAt: null, stoppedAt: null, $or: [{ askedAt: null }, ...(again ? [{ askedAt: { $lte: new Date(now - CONFIRM_DAYS * DAY) } }] : [])] },
      { $set: { askedAt: now, tokenHash: sha256(token), tokenExpiresAt: new Date(now.getTime() + CONFIRM_DAYS * DAY) }, $unset: { problem: 1 } },
    );
    if (!claimed) continue;
    const release = (problem) => ReportAddress.updateOne({ _id: claimed._id, askedAt: now }, { $set: { problem }, $unset: { askedAt: 1, tokenHash: 1, tokenExpiresAt: 1 } });
    if (!(await takeMail(partner))) { await release(overLimit(mailCap(partner))); return; }
    const url = `${env.APP_URL}/r/${token}`;
    const result = await sendNow({ to: email, ...buildConfirmEmail({ product, organization: safeName(place.organizationName), url, days: CONFIRM_DAYS }) });
    if (result.status === 'not_configured') await release('Email is not set up on this server.');
    if (result.status !== 'failed') continue;
    console.error(`Confirmation email for ${scopeKey} was not sent:`, result.error);
    if (NEVER_LEFT.test(result.error)) await release(mailProblem(result.error));
    else await ReportAddress.updateOne({ _id: claimed._id }, { $set: { problem: mailProblem(result.error) } });
  }
}

// ---- the page behind the confirmation email ----
async function findAsk(token) {
  const row = await ReportAddress.findOne({ tokenHash: sha256(token) }).lean();
  if (!row) throw new AppError(404, 'This link does not work. Use the link in the newest email.', { code: 'LINK_UNKNOWN' });
  return { row, place: await activePartner(row.partner) };
}
const gone = (state, message, days) => new AppError(410, message, { code: `LINK_${state.toUpperCase()}`, details: { state, ...(days && { days }) } });
async function openAsk(token) {
  const { row, place } = await findAsk(token);
  if (!place) throw gone('closed', 'This organization is no longer active here, so there is nothing to confirm.');
  if (row.tokenExpiresAt < new Date() && !row.confirmedAt) throw gone('expired', 'This link has expired.', CONFIRM_DAYS);
  return { row, place };
}
export async function readAsk(token) {
  const { row, place } = await openAsk(token); const { organizationName: product } = await Setting.current();
  return { product, organization: safeName(place.organizationName), email: row.email, state: row.stoppedAt ? 'stopped' : row.confirmedAt ? 'confirmed' : 'open', expiresAt: row.tokenExpiresAt };
}
/** Saying yes on this page also takes back an earlier stop: only the person who owns the address has the link. */
export async function confirmAsk(token) {
  const { row } = await openAsk(token);
  const done = await ReportAddress.updateOne({ _id: row._id, tokenHash: row.tokenHash, $or: [{ confirmedAt: null }, { stoppedAt: { $ne: null } }] }, { $set: { confirmedAt: new Date() }, $unset: { stoppedAt: 1, problem: 1 } });
  if (done.modifiedCount) await audit(undefined, 'report.confirmed', 'ReportAddress', row._id, { summary: `${row.email} agreed to get reports` });
  return readAsk(token);
}
export async function refuseAsk(token) {
  const { row } = await findAsk(token);
  await stopFor(row.partner, row.email);
  return { email: row.email, state: 'stopped' };
}

/** Holds for every report of this sender, now and later. */
export async function stopFor(partner, email) {
  const row = { scopeKey: scopeOf(partner), email };
  await ReportAddress.updateOne(row, { $setOnInsert: { partner: partner ?? null } }, { upsert: true });
  const done = await ReportAddress.findOneAndUpdate({ ...row, stoppedAt: null }, { $set: { stoppedAt: new Date() } });
  if (done) await audit(undefined, 'report.stopped', 'ReportAddress', done._id, { summary: `${email} stopped report emails` });
  return Boolean(done);
}
export async function resumeFor(partner, email) {
  await adoptOldStops([scopeOf(partner)]);
  const done = await ReportAddress.findOneAndUpdate({ scopeKey: scopeOf(partner), email, stoppedAt: { $ne: null } }, { $set: { confirmedAt: new Date() }, $unset: { stoppedAt: 1 } });
  if (done) await audit(undefined, 'report.resumed', 'ReportAddress', done._id, { summary: `${email} started report emails again` });
  return Boolean(done);
}
