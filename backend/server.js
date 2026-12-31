import app from './app.js';
import { connectDb, disconnectDb } from './config/db.js';
import env from './config/env.js';
import { ensureTemplates } from './services/certificateService.js';
import { backfillSearch } from './services/search/index.js';
import { startWorker } from './services/worker.js';
import { background } from './utils/background.js';

await connectDb();
await ensureTemplates();
const stopWorker = startWorker();
// Runs in the background, so a large database does not delay the start.
background('Search backfill', backfillSearch);
const server = app.listen(env.PORT, () => console.log(`API ready on port ${env.PORT} (${env.NODE_ENV})`));

async function shutdown() {
  stopWorker();
  server.close(async () => { await disconnectDb(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
