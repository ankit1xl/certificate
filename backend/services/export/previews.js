// featureos:export-anywhere@1.0.1
import AppError from '../../utils/AppError.js';
import { randomToken } from '../../utils/crypto.js';

/** Files built for a preview, kept for a short while so pressing Export does not build them twice. */
const KEEP = 10 * 60_000;
const MAX_BYTES = 100 * 1024 * 1024;
const files = new Map();
let held = 0;

function drop(token) {
  held -= files.get(token)?.buffer.length ?? 0;
  files.delete(token);
}
export function sweepPreviews() {
  for (const [token, { until }] of files) if (until <= Date.now()) drop(token);
}
export function keepPreview(file) {
  const token = randomToken(24);
  sweepPreviews();
  if (file.buffer.length > MAX_BYTES / 4) return token;
  files.set(token, { ...file, until: Date.now() + KEEP });
  held += file.buffer.length;
  for (const oldest of files.keys()) { if (held <= MAX_BYTES) break; drop(oldest); }
  return token;
}
export function takePreview(token, userId) {
  sweepPreviews();
  const file = files.get(token);
  if (!file || file.userId !== String(userId)) throw new AppError(410, 'This preview is no longer held. Export the file again.', { code: 'PREVIEW_GONE' });
  return file;
}
