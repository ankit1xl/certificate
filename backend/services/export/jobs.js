// featureos:export-anywhere@1.0.1
import env from '../../config/env.js';
import ExportJob from '../../models/ExportJob.js';
import Partner from '../../models/Partner.js';
import Student from '../../models/Student.js';
import User from '../../models/User.js';
import AppError, { notFound } from '../../utils/AppError.js';
import { ROLES } from '../../utils/constants.js';
import { queueEmail } from '../emailService.js';
import { readFile, removeFile, saveFile } from '../storageService.js';
import { authorize } from './source.js';

const LEASE = 2 * 60_000;
const KEEP = 24 * 3_600_000;
const MAX_ATTEMPTS = 3;
const MAX_RUNNING = 3;
const lease = () => new Date(Date.now() + LEASE);
const plainError = (err) => (err instanceof AppError ? err.message : 'The file could not be made. Try again.');

export async function checkRoom(userId) {
  if (await ExportJob.countDocuments({ user: userId, status: 'running' }) >= MAX_RUNNING) {
    throw new AppError(429, `You already have ${MAX_RUNNING} exports being prepared. Wait for one to finish.`, { code: 'TOO_MANY_EXPORTS' });
  }
}
export const startJob = ({ caller, request, source, filename, ip }) => ExportJob.create({
  user: caller.user._id, source: source.key, name: source.name, request, filename, ip, leaseUntil: lease(),
});

const notify = (job, user, template, data = {}) => queueEmail({
  user: user._id, to: user.email, template, data: { name: user.name, source: job.name, filename: job.filename, url: `${env.APP_URL}/exports/${job._id}`, ...data },
});
/** Waits for the file, stores it and tells its owner. A job that was claimed by someone else in the meantime is left to them. */
export async function finishJob(job, user, work) {
  const mine = { _id: job._id, status: 'running', attempts: job.attempts };
  const beat = setInterval(() => ExportJob.updateOne(mine, { leaseUntil: lease() }).catch(() => {}), LEASE / 4);
  try {
    const { buffer, filename, type, rows } = await work;
    const fileKey = `exports/${job._id}-${job.attempts}`;
    await saveFile(fileKey, buffer);
    const done = await ExportJob.updateOne(mine, { status: 'ready', fileKey, filename, type, rows, size: buffer.length, finishedAt: new Date(), expiresAt: new Date(Date.now() + KEEP) });
    if (!done.modifiedCount) { await removeFile(fileKey); return; }
    await notify({ ...job.toObject(), filename }, user, 'exportReady', { rows });
  } catch (err) {
    if (!(err instanceof AppError)) console.error(`Export ${job._id} failed:`, err);
    const failed = await ExportJob.updateOne(mine, { status: 'failed', error: plainError(err), finishedAt: new Date() });
    if (failed.modifiedCount) await notify(job, user, 'exportFailed', { reason: plainError(err) });
  } finally { clearInterval(beat); }
}

/** Rebuilds who is asking from the database, so an account that lost its access since then gets nothing. */
async function callerOf(userId) {
  const user = await User.findOne({ _id: userId, isActive: true, deletedAt: null });
  if (!user) throw new AppError(403, 'This account is no longer active');
  const partner = user.role === ROLES.PARTNER ? await Partner.findOne({ user: user._id, status: 'active' }) : undefined;
  const student = user.role === ROLES.STUDENT ? await Student.findOne({ user: user._id, deletedAt: null }) : undefined;
  return { user, partner, student };
}
/** Picks up exports whose process stopped. `produce` is passed in because it needs this file. */
export async function recoverJobs(produce) {
  for (;;) {
    const job = await ExportJob.findOneAndUpdate(
      { status: 'running', leaseUntil: { $lt: new Date() } }, { $set: { leaseUntil: lease() }, $inc: { attempts: 1 } }, { sort: { leaseUntil: 1 }, returnDocument: 'after' },
    );
    if (!job) return;
    const owner = await User.findById(job.user);
    const work = job.attempts > MAX_ATTEMPTS
      ? Promise.reject(new AppError(500, 'The file could not be made after several tries. Narrow the filter and try again.'))
      : callerOf(job.user).then((caller) => produce(job.request, caller, { ip: job.ip, at: job.createdAt }));
    if (owner) await finishJob(job, owner, work);
    else { work.catch(() => {}); await ExportJob.updateOne({ _id: job._id }, { status: 'failed', error: 'The account no longer exists' }); }
  }
}
export async function expireJobs() {
  const due = await ExportJob.find({ status: 'ready', expiresAt: { $lte: new Date() } }).select('fileKey').limit(200).lean();
  for (const job of due) {
    await removeFile(job.fileKey);
    await ExportJob.updateOne({ _id: job._id }, { $set: { status: 'expired' }, $unset: { fileKey: 1 } });
  }
}

const statusOf = (job) => (job.status === 'ready' && job.expiresAt <= new Date() ? 'expired' : job.status);
async function ownJob(id, user) {
  const job = await ExportJob.findOne({ _id: id, user: user._id }).lean();
  if (!job) throw notFound('Export');
  return job;
}
export async function jobStatus(id, user) {
  const job = await ownJob(id, user);
  const { _id, name, filename, size, rows, error, createdAt, expiresAt } = job;
  return { _id, status: statusOf(job), name, filename, size, rows, ...(error && { error }), createdAt, expiresAt };
}
export async function jobFile(id, caller) {
  const job = await ownJob(id, caller.user);
  const status = statusOf(job);
  if (status === 'running') throw new AppError(409, 'This file is still being prepared', { code: 'NOT_READY' });
  if (status === 'failed') throw new AppError(409, job.error, { code: 'EXPORT_FAILED' });
  await authorize(job.request, caller); // access may have changed since the file was made
  const buffer = status === 'ready' ? await readFile(job.fileKey) : null;
  if (!buffer) throw new AppError(410, 'This file has expired. Export it again.', { code: 'EXPIRED' });
  return { buffer, filename: job.filename, type: job.type };
}
