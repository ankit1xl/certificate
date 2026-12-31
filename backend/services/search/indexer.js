// featureos:global-header@1.0.0
import env from '../../config/env.js';
import SearchDocument, { SearchState } from '../../models/SearchDocument.js';
import { isDuplicateKey } from '../../utils/AppError.js';
import { normalize } from './normalize.js';
import { provider, providers } from './providers.js';

const BATCH = 500;
const HOUR = 3_600_000;

function toRow(p, record, extra) {
  const { refs = [], ...doc } = p.toDocument(record, extra);
  return {
    source: p.key, recordId: record._id, module: p.module, refId: '', partners: [], students: [], courses: [], parent: null, date: record.updatedAt ?? record._id.getTimestamp(), ...doc,
    refNorms: refs.map(normalize).filter(Boolean), titleNorm: normalize(doc.title), subNorm: normalize(doc.sub),
  };
}
async function upsert(rows) {
  if (!rows.length) return;
  // "date" stops a slow writer from putting an older copy over a newer one: its upsert then hits the unique index and is dropped.
  await SearchDocument.bulkWrite(rows.map((row) => ({
    updateOne: { filter: { source: row.source, recordId: row.recordId, date: { $lte: row.date } }, update: { $set: row }, upsert: true },
  })), { ordered: false }).catch((err) => {
    const errors = [err.writeErrors ?? []].flat();
    if (!(errors.length ? errors.every((e) => (e.code ?? e.err?.code) === 11000) : isDuplicateKey(err))) throw err;
  });
}

/** Makes the index match the database for these records: changed ones are written, missing ones removed. */
async function syncBatch(p, ids) {
  const query = p.model.find({ ...p.indexable, _id: { $in: ids } }).select(p.select);
  if (p.populate) query.populate(p.populate);
  const records = await query.lean();
  const extra = await p.prepare?.(records);
  const rows = records.map((r) => toRow(p, r, extra));
  if (p.dependents) {
    const before = new Map((await SearchDocument.find({ source: p.key, recordId: { $in: ids } }).select('recordId title').lean()).map((d) => [String(d.recordId), d.title]));
    const renamed = rows.filter((r) => before.has(String(r.recordId)) && before.get(String(r.recordId)) !== r.title).map((r) => r.recordId);
    // Dependents go first, so an interrupted run still sees the old title and tries again.
    if (renamed.length) for (const [key, filter] of p.dependents(renamed)) await syncWhere(provider(key), filter);
  }
  await upsert(rows);
  const kept = new Set(records.map((r) => String(r._id)));
  const gone = ids.filter((id) => !kept.has(String(id)));
  if (gone.length) await SearchDocument.deleteMany({ source: p.key, recordId: { $in: gone } });
}
async function inBatches(cursor, pick, run) {
  let batch = [];
  for await (const item of cursor) {
    batch.push(pick(item));
    if (batch.length === BATCH) { await run(batch); batch = []; }
  }
  if (batch.length) await run(batch);
}
async function syncWhere(p, filter) {
  await inBatches(p.model.find(filter).select('_id').lean().cursor(), (r) => r._id, (ids) => syncBatch(p, ids));
}
const removeOrphans = (p) => inBatches(SearchDocument.find({ source: p.key }).select('recordId').lean().cursor(), (d) => d.recordId, async (ids) => {
  const alive = new Set((await p.model.find({ ...p.indexable, _id: { $in: ids } }).select('_id').lean()).map((r) => String(r._id)));
  const gone = ids.filter((id) => !alive.has(String(id)));
  if (gone.length) await SearchDocument.deleteMany({ source: p.key, recordId: { $in: gone } });
});

/**
 * Call after a write commits: syncSearch('students', id) or a list of ids.
 * It reads the records again, so one call covers create, update and delete. It never throws: search must not break a write.
 */
export async function syncSearch(key, ids) {
  if (!env.GLOBAL_SEARCH) return;
  try {
    const list = [ids].flat().filter(Boolean);
    if (!list.length) return;
    await SearchDocument.init();
    for (let i = 0; i < list.length; i += BATCH) await syncBatch(provider(key), list.slice(i, i + BATCH));
  } catch (err) {
    console.error(`Search index for "${key}" was not updated, the nightly check will retry:`, err.message);
  }
}

/** Indexes every record of the modules that are new, changed version or empty. Safe to repeat. */
export async function backfillSearch() {
  if (!env.GLOBAL_SEARCH) {
    // Forget what was indexed, so turning search back on starts from a full index.
    await SearchState.deleteMany({});
    return [];
  }
  await SearchDocument.init();
  const done = [];
  const states = new Map((await SearchState.find().lean()).map((s) => [s._id, s]));
  for (const p of providers()) {
    try {
      const current = states.get(p.key)?.version === p.version;
      if (current && (await SearchDocument.exists({ source: p.key }) || !(await p.model.exists(p.indexable)))) continue;
      await syncWhere(p, p.indexable);
      await removeOrphans(p);
      await SearchState.updateOne({ _id: p.key }, { version: p.version, completedAt: new Date() }, { upsert: true });
      done.push(p.key);
    } catch (err) {
      console.error(`Search backfill for "${p.key}" failed, it runs again on the next start:`, err.message);
    }
  }
  return done;
}

/** Repairs anything a missed hook left behind: recent changes are written again and deleted records removed. */
export async function reconcileSearch(since = new Date(Date.now() - 25 * HOUR)) {
  if (!env.GLOBAL_SEARCH) return true;
  let clean = true;
  for (const p of providers()) {
    try {
      await syncWhere(p, p.sweep ? {} : { updatedAt: { $gte: since } });
      await removeOrphans(p);
    } catch (err) {
      clean = false;
      console.error(`Search reconcile for "${p.key}" failed:`, err.message);
    }
  }
  return clean;
}

const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
/** Runs once a day after 02:00 India time, on one process. A night missed while the server was down is caught up. */
export async function nightlyReconcile(now = new Date()) {
  if (!env.GLOBAL_SEARCH) return false;
  const at = Object.fromEntries(clock.formatToParts(now).map((x) => [x.type, x.value]));
  if (Number(at.hour) < 2) return false;
  const day = `${at.year}-${at.month}-${at.day}`;
  const state = await SearchState.findById('reconcile').lean();
  if (!state) {
    // First start: the backfill has just read everything.
    await SearchState.updateOne({ _id: 'reconcile' }, { $setOnInsert: { day, completedAt: now } }, { upsert: true });
    return false;
  }
  const claimed = await SearchState.updateOne({ _id: 'reconcile', day: { $ne: day } }, { day });
  if (!claimed.modifiedCount) return false;
  const last = state.completedAt?.getTime() ?? 0;
  if (await reconcileSearch(new Date(Math.min(now - 25 * HOUR, last - HOUR)))) await SearchState.updateOne({ _id: 'reconcile' }, { completedAt: now });
  return true;
}
