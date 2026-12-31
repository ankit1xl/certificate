import mongoose from 'mongoose';
import env from '../config/env.js';
import { background } from '../utils/background.js';
import { sha256 } from '../utils/crypto.js';
import { ensureTemplates } from './certificateService.js';
import { backfillSearch } from './search/index.js';

/**
 * Unique indexes carry the duplicate-prevention guarantees, so they must exist before the first request.
 * Asking the database to build all of them takes a round trip each, so what was built last is remembered next to the data.
 */
async function ensureIndexes() {
  const models = Object.values(mongoose.models).sort((a, b) => a.modelName.localeCompare(b.modelName));
  const version = sha256(JSON.stringify(models.map((m) => [m.modelName, m.schema.indexes()])));
  const states = mongoose.connection.collection('systemstates');
  if (await states.findOne({ _id: 'indexes', version })) return;
  await Promise.all(models.map((m) => m.createIndexes()));
  await states.updateOne({ _id: 'indexes' }, { $set: { version, builtAt: new Date() } }, { upsert: true });
}

async function start(uri) {
  if (mongoose.connection.readyState !== 1) {
    // Many copies of the app may run at once and share the connection limit of the database.
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5, autoIndex: false, autoCreate: false });
  }
  await ensureIndexes();
  await ensureTemplates();
  background('Search backfill', backfillSearch);
}

let starting;
/** The Vercel counterpart of server.js: once for each copy of the app, shared by the requests that arrive meanwhile, tried again after a failure. */
export function ready(uri = env.MONGODB_URI) {
  starting ??= start(uri).catch((err) => { starting = undefined; throw err; });
  return starting;
}
