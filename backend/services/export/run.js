// featureos:export-anywhere@1.0.1
import { Worker } from 'node:worker_threads';
import env from '../../config/env.js';
import AppError from '../../utils/AppError.js';
import { buildFile } from './formats.js';

// A big file would block every other request while it is written, so it is written on another thread.
const INLINE_WORK = 40_000;
const COST = { pdf: 8, xlsx: 4, zip: 12 }; // against writing one cell of text
// A Vercel function has 2 GB in all; past the thread's own limit the export fails cleanly instead of taking the function with it.
const MAX_THREADS = env.onVercel ? 1 : 2;
const THREAD_MB = env.onVercel ? 1200 : 2048;
let active = 0;
const waiting = [];
const acquire = () => new Promise((resolve) => { if (active < MAX_THREADS) { active += 1; resolve(); } else waiting.push(resolve); });
const release = () => { const next = waiting.shift(); if (next) next(); else active -= 1; };

const inThread = (data) => new Promise((resolve, reject) => {
  const worker = new Worker(new URL('./builder-worker.js', import.meta.url), { workerData: data, resourceLimits: { maxOldGenerationSizeMb: THREAD_MB } });
  worker.once('message', ({ bytes, error }) => {
    if (bytes) resolve(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    else reject(error.status ? new AppError(error.status, error.message, { code: error.code }) : new Error(error.message));
  });
  worker.once('error', reject);
  worker.once('exit', (code) => reject(new Error(`The export thread stopped (${code})`))); // ignored once settled
});
export async function build(data) {
  const cells = data.tables.reduce((sum, t) => sum + t.rows.length * t.columns.length, 0);
  if (cells * (COST[data.format] ?? 1) <= INLINE_WORK) return buildFile(data);
  await acquire();
  try { return await inThread(data); } finally { release(); }
}
