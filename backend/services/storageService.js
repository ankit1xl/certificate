import fs from 'node:fs/promises';
import path from 'node:path';
import * as vercelBlob from '@vercel/blob';
import env from '../config/env.js';
import AppError from '../utils/AppError.js';

// Private storage. No file ever has a public address: every download goes through a route that checks who is asking.
// Two places to keep files, chosen by the environment; the rest of the app only knows the three functions at the end.
function resolve(key) {
  const full = path.resolve(env.storageRoot, key);
  if (!full.startsWith(env.storageRoot + path.sep)) throw new Error('Invalid storage key');
  return full;
}
const disk = {
  async save(key, buffer) {
    const full = resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buffer);
  },
  async read(key) {
    try {
      return await fs.readFile(resolve(key));
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  },
  remove: (key) => fs.rm(resolve(key), { force: true }),
};

let client = vercelBlob;
/** Tests hand in a fake Vercel Blob client. */
export const useBlobClient = (next) => { client = next; };
const access = 'private'; // a store made as public refuses this, which is what we want
const blob = {
  async save(key, buffer) {
    resolve(key);
    // Without a random suffix the name stays the key. A retry writes the same file again.
    await client.put(key, buffer, { access, allowOverwrite: true, contentType: 'application/octet-stream' });
  },
  async read(key) {
    resolve(key);
    const found = await client.get(key, { access });
    return found?.statusCode === 200 ? Buffer.from(await new Response(found.stream).arrayBuffer()) : null;
  },
  async remove(key) { resolve(key); await client.del(key); },
};

const missing = async () => {
  throw new AppError(503, 'File storage is not set up. Connect a private Vercel Blob store to this project and deploy again.', { code: 'STORAGE_OFF' });
};
// The disk of a Vercel function disappears, so nothing may be written there.
const store = env.useBlob ? blob : env.onVercel ? { save: missing, read: missing, remove: missing } : disk;

export async function saveFile(key, buffer) { await store.save(key, buffer); return key; }
export const readFile = (key) => store.read(key);
export const removeFile = (key) => store.remove(key);
