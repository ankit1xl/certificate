// featureos:export-anywhere@1.0.1
import { parentPort, workerData } from 'node:worker_threads';
import { buildFile } from './formats.js';

try {
  const buffer = await buildFile(workerData);
  const bytes = new Uint8Array(buffer);
  parentPort.postMessage({ bytes }, [bytes.buffer]);
} catch (err) {
  parentPort.postMessage({ error: { message: err.message, status: err.status, code: err.code } });
}
