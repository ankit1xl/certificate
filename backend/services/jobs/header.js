// featureos:global-header@1.0.0
import { nightlyReconcile } from '../search/index.js';

/** [{ name, every: milliseconds, run }] started by services/worker.js. It looks once a minute whether tonight's 02:00 check is due. */
export default [{ name: 'search reconcile', every: 60_000, run: () => nightlyReconcile() }];
