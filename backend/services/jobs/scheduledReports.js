/* featureos:scheduled-reports-module@1.0.8 */
import { cleanFiles } from '../scheduledReports/links.js';
import { sweep } from '../scheduledReports/send.js';

/** [{ name, every: milliseconds, run }] started by services/worker.js */
export default [{ name: 'scheduled reports', every: 60_000, run: () => sweep() }, { name: 'old report files', every: 3_600_000, run: () => cleanFiles() }];
