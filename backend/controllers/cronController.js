import env from '../config/env.js';
import { runJobs } from '../services/worker.js';
import AppError from '../utils/AppError.js';
import { background } from '../utils/background.js';
import { safeEqual, sha256 } from '../utils/crypto.js';
import { ok } from '../utils/http.js';

/** Callers such as free ping services give up after about 30 seconds. Past this the answer is "running" and the work goes on. */
export const patience = { ms: 20_000 };

/** Runs every background job once. Called by Vercel's cron or any scheduler that sends the secret. */
export async function cron(req, res) {
  if (!env.CRON_SECRET) throw new AppError(503, 'Set CRON_SECRET to use this address', { code: 'CRON_OFF' });
  // Hashed first, so neither the content nor the length of the secret can be measured.
  if (!safeEqual(sha256(req.get('authorization') ?? ''), sha256(`Bearer ${env.CRON_SECRET}`))) throw new AppError(401, 'The secret is missing or wrong', { code: 'UNAUTHENTICATED' });
  res.set('Cache-Control', 'no-store');
  const work = background('Scheduled jobs', runJobs);
  let timer;
  const jobs = await Promise.race([work, new Promise((resolve) => { timer = setTimeout(resolve, patience.ms, null); })]).finally(() => clearTimeout(timer));
  // A timer service only looks at the status, so a failure must not look like success.
  if (jobs?.some((j) => j.result === 'failed')) return res.status(500).json({ success: false, message: 'Some jobs failed. The reason is in the server log.', code: 'JOBS_FAILED', data: { jobs } });
  return jobs ? ok(res, { jobs }) : ok(res, { running: true }, 'The jobs are still running', 202);
}
