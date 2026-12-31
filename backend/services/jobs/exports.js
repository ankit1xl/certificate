// featureos:export-anywhere@1.0.1
import { cleanExports, recoverExports } from '../export/index.js';

/** [{ name, every: milliseconds, run }] started by services/worker.js */
export default [
  { name: 'interrupted exports', every: 30_000, run: recoverExports },
  { name: 'expired exports', every: 5 * 60_000, run: cleanExports },
];
