import { getDeadline, waitUntil } from '@vercel/functions';
import env from '../config/env.js';

/**
 * Runs work that goes on after the response. Use it for every such piece of work: Vercel stops a function once it has answered,
 * unless it is told to wait. A failure is logged and never thrown. The returned promise is for tests and for work that joins it.
 */
export function background(name, work) {
  const done = Promise.resolve().then(work).catch((err) => console.error(`${name} failed:`, err.message));
  if (env.onVercel) waitUntil(done);
  return done;
}

const MARGIN = 30_000; // left to finish what was started before Vercel stops the function
/** When long work must hand over to a later run. A normal server has no such limit. */
export const stopAt = () => (env.onVercel ? (getDeadline()?.getTime() ?? Date.now() + 270_000) - MARGIN : Infinity);
