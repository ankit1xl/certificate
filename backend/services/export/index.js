// featureos:export-anywhere@1.0.1
import { audit } from '../../utils/audit.js';
import { background } from '../../utils/background.js';
import { randomToken } from '../../utils/crypto.js';
import { decode } from './decode.js';
import { contentType, fileName, FORMATS } from './formats.js';
import { checkRoom, expireJobs, finishJob, recoverJobs, startJob } from './jobs.js';
import { keepPreview, sweepPreviews, takePreview } from './previews.js';
import { build } from './run.js';
import { authorize, load } from './source.js';
import { dayText } from './values.js';

export { count, describe, MAX_ROWS } from './source.js';
export { jobFile, jobStatus } from './jobs.js';

const PREVIEW_ROWS = 200;
/** Past this the request is answered and the work goes on in the background. Tests shorten it. */
export const handoff = { ms: 10_000 };
const LABELS = { filtered: 'current filter', all: 'all records', selected: 'selected rows' };

const log = (ctx, request, { source, rows, filename, columns }) => audit(ctx, 'export.created', 'Export', source.key, {
  summary: `${rows} ${rows === 1 ? 'row' : 'rows'} of ${source.name} as ${FORMATS[request.format].label} (${LABELS[request.scope]})`,
  after: { source: source.key, scope: request.scope, format: request.format, columns, rows, filename, query: request.query, options: request.options },
});

/** Reads, builds and logs one export. The file is only handed over once the log entry exists. */
async function produce(request, caller, { ip, at } = {}) {
  const { data, total, source, chosen } = await load(request, caller, { at });
  const file = { buffer: await build(data), filename: fileName(data), type: contentType(data), rows: total };
  await log({ user: caller.user, ip }, request, { ...file, source, columns: chosen.map((c) => c.key) });
  return file;
}

/** -> { file } when it is quick, { job } when it is not. */
export async function runExport(request, caller, { ip }) {
  const { source } = await authorize(request, caller);
  await checkRoom(caller.user._id);
  const work = produce(request, caller, { ip });
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, handoff.ms, null); });
  const file = await Promise.race([work, late]).finally(() => clearTimeout(timer));
  if (file) return { file };
  work.catch(() => {}); // reported by finishJob
  const job = await startJob({ caller, request, source, filename: fileName(stemOf(request, source)), ip });
  background(`Export ${job._id}`, () => finishJob(job, caller.user, work));
  return { job };
}
const stemOf = (request, source) => ({ stem: `${source.key}-${dayText(new Date())}${request.scope === 'selected' ? '-selection' : ''}`, format: request.format, options: request.options });

/** Builds the file Export would build, from at most 200 rows, then reads those bytes back. */
export async function preview(request, caller) {
  const { data, total, shown, source, chosen } = await load(request, caller, { cap: PREVIEW_ROWS });
  const buffer = await build(data);
  const { view, facts, cut } = await decode(buffer, data);
  const filename = fileName(data);
  const whole = shown === total;
  let size = buffer.length;
  if (!whole) {
    // What the rows add is measured, so a cover sheet or an embedded font is not multiplied.
    const fewer = await build({ ...data, tables: data.tables.map((t) => ({ ...t, rows: t.rows.slice(0, 20) })) });
    const base = data.tables.reduce((sum, t) => sum + Math.min(20, t.rows.length), 0);
    size = Math.round(buffer.length + (Math.max(0, buffer.length - fewer.length) / Math.max(1, shown - base)) * (total - shown));
  }
  const token = whole
    ? keepPreview({ buffer, filename, type: contentType(data), rows: total, request, source: { key: source.key, name: source.name }, columns: chosen.map((c) => c.key), userId: String(caller.user._id) })
    : randomToken(24); // nothing is kept: downloading it answers 410
  return { filename, size, ...(!whole && { sizeEstimated: true }), totalRows: total, shownRows: shown, truncated: !whole || Boolean(cut), facts, view, token };
}
export async function previewFile(token, caller, { ip }) {
  const file = takePreview(token, caller.user._id);
  await authorize(file.request, caller);
  await log({ user: caller.user, ip }, file.request, file);
  return file;
}

export const recoverExports = () => recoverJobs(produce);
export async function cleanExports() { sweepPreviews(); await expireJobs(); }
