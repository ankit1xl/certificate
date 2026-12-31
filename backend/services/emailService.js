/* featureos:scheduled-reports-module@1.0.8 */
import { getDeadline } from '@vercel/functions';
import nodemailer from 'nodemailer';
import env from '../config/env.js';
import Notification from '../models/Notification.js';
import Setting from '../models/Setting.js';
import { renderEmail } from '../templates/emails/index.js';
import { background } from '../utils/background.js';

const MAX_ATTEMPTS = 5;
const connect = (pool) => nodemailer.createTransport({
  host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, pool, connectionTimeout: 20_000, greetingTimeout: 20_000, socketTimeout: 60_000,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});
// Vercel freezes the app between requests, and a connection kept open would be dead when it wakes up.
let transport = env.SMTP_HOST ? connect(!env.onVercel) : null;
let replaced = false;
export const emailConfigured = Boolean(transport);
/** What a screen may say about the mail server. Never the user name or password. */
export const mailServer = () => ({
  configured: Boolean(transport), from: env.MAIL_FROM ?? env.SMTP_USER ?? null,
  missing: transport ? [] : [!env.SMTP_HOST && 'SMTP_HOST', !(env.MAIL_FROM ?? env.SMTP_USER) && 'MAIL_FROM'].filter(Boolean),
});
/** Tests hand in a fake transport; null means no mail server. */
export const useTransport = (next) => { transport = next; replaced = true; };

/** Sends one message now and reports honestly what happened, in the mail server's own words. */
export async function sendNow({ to, subject, html, text, attachments, headers }) {
  if (!transport) return { status: 'not_configured' };
  try {
    const info = await transport.sendMail({ from: env.MAIL_FROM ?? env.SMTP_USER, to, subject, html, text, attachments, headers });
    if (info?.rejected?.length) return { status: 'failed', error: `The mail server refused ${info.rejected.join(', ')}` };
    return { status: 'sent' };
  } catch (err) {
    return { status: 'failed', error: String(err.message).slice(0, 500) };
  }
}

async function build({ user, to, template, data }, org) {
  const { subject, html, text } = renderEmail(template, { org, ...data });
  if (!transport && env.NODE_ENV === 'development') console.log(`\n[email not sent: SMTP not configured] to ${to}\n${subject}\n${text}\n`);
  return transport
    ? { user, to, template, subject, html }
    : { user, to, template, subject, status: 'not_configured' };
}

/** Queues messages; delivery happens in the background so requests never wait on SMTP. On Vercel, where no timer picks them up, it starts at once. */
export async function queueEmails(messages) {
  const list = messages.filter((m) => m.to);
  if (!list.length) return;
  const { organizationName } = await Setting.current();
  await Notification.insertMany(await Promise.all(list.map((m) => build(m, organizationName))));
  if (env.onVercel && transport) background('Email delivery', deliverAll);
}
export const queueEmail = (message) => queueEmails([message]);

/** Tries at most `batch` waiting emails and returns how many there were. */
export async function deliverQueued(batch = 25, via = transport) {
  if (!via) return 0;
  for (let i = 0; i < batch; i += 1) {
    // Claiming with a lease means a crash mid-send is retried after 5 minutes.
    const n = await Notification.findOneAndUpdate(
      { status: { $in: ['queued', 'sending'] }, nextAttemptAt: { $lte: new Date() } },
      { $set: { status: 'sending', nextAttemptAt: new Date(Date.now() + 5 * 60_000) }, $inc: { attempts: 1 } },
      { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
    ).select('+html');
    if (!n) return i;
    try {
      await via.sendMail({ from: env.MAIL_FROM ?? env.SMTP_USER, to: n.to, subject: n.subject, html: n.html });
      // The body may contain a password link, so it is dropped once delivered.
      await Notification.updateOne({ _id: n._id }, { $set: { status: 'sent', sentAt: new Date() }, $unset: { html: 1 } });
    } catch (err) {
      const giveUp = n.attempts >= MAX_ATTEMPTS;
      await Notification.updateOne({ _id: n._id }, {
        $set: { status: giveUp ? 'failed' : 'queued', lastError: err.message, nextAttemptAt: new Date(Date.now() + 2 ** n.attempts * 30_000) },
        ...(giveUp && { $unset: { html: 1 } }),
      });
    }
  }
  return batch;
}

const LANES = 3;
const MARGIN = 30_000; // left to finish what was started before Vercel stops the function
let sending = null;
let more = false;
async function sendAll(until) {
  await null; // `sending` must be set before anything below can clear it
  const via = env.onVercel && !replaced ? connect(true) : transport;
  const lane = async () => { while (Date.now() < until && await deliverQueued(1, via)); };
  try {
    while (more && Date.now() < until) { more = false; await Promise.all(Array.from({ length: LANES }, lane)); }
  } finally {
    sending = null;
    if (via !== transport) via.close();
  }
}
/** Sends everything that waits, however much. Calls while it runs join it, and it looks again before it stops. */
export function deliverAll() {
  if (!transport) return Promise.resolve();
  more = true;
  sending ??= sendAll((getDeadline()?.getTime() ?? Date.now() + 270_000) - MARGIN);
  return sending;
}
