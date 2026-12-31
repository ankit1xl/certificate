import env from '../config/env.js';
import { background } from '../utils/background.js';
import { deliverAll, deliverQueued } from './emailService.js';
import { submitExpired } from './examService.js';
import { recoverStuckUploads } from './importService.js';
import exportJobs from './jobs/exports.js';
import headerJobs from './jobs/header.js';
import reportJobs from './jobs/scheduledReports.js';
import { retryUnfulfilled } from './paymentService.js';

/** Every job claims its records in the database, so running one in two processes at once is safe. */
export const jobs = [
  // On Vercel there may be no next round for hours, so one round sends everything.
  { name: 'email', every: 5_000, run: () => (env.onVercel ? deliverAll() : deliverQueued()) },
  { name: 'expired exams', every: 15_000, run: () => submitExpired() },
  { name: 'unfulfilled payments', every: 60_000, run: retryUnfulfilled },
  { name: 'stuck uploads', every: 60_000, run: recoverStuckUploads },
  ...headerJobs, ...exportJobs, ...reportJobs,
];

const running = new Set();
/** Runs one job without ever overlapping itself in this process. */
async function runJob(job) {
  if (running.has(job.name)) return 'already running';
  running.add(job.name);
  try { await job.run(); return 'done'; } catch (err) {
    console.error(`Background job "${job.name}" failed:`, err.message);
    return 'failed';
  } finally { running.delete(job.name); }
}

/** A long-lived server: each job on its own interval. */
export function startWorker(list = jobs) {
  const timers = list.map((job) => setInterval(runJob, job.every, job).unref());
  return () => timers.forEach(clearInterval);
}
/** Everything once, for /api/cron. A failing job does not stop the others. */
export const runJobs = (list = jobs) => Promise.all(list.map(async (job) => ({ name: job.name, result: await runJob(job) })));

const GAP = 60_000;
let last = 0;
/** Vercel has no timers between requests, so ordinary traffic also moves the jobs along, at most once a minute for each copy of the app. */
export function runJobsSoon(now = Date.now()) {
  if (now - last < GAP) return false;
  last = now;
  background('Background jobs', () => runJobs());
  return true;
}
