import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import env from '../config/env.js';

const PIECE = 256 * 1024;
const BIG = 1024 * 1024;
function* pieces(buffer) { for (let i = 0; i < buffer.length; i += PIECE) yield buffer.subarray(i, i + PIECE); }

/** Vercel refuses a response above 4.5 MB unless it is streamed, so there a big one is sent in pieces. */
export async function sendBuffer(res, buffer) {
  if (!env.onVercel || buffer.length <= BIG) { res.send(buffer); return; }
  try { await pipeline(Readable.from(pieces(buffer)), res); } catch (err) {
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('A download was cut off:', err.message); // otherwise the visitor cancelled it
  }
}
export function ok(res, data, message, status = 200) {
  const body = { success: true, message, data };
  if (!env.onVercel) return res.status(status).json(body);
  return sendBuffer(res.status(status).type('json'), Buffer.from(JSON.stringify(body)));
}
export const created = (res, data, message) => ok(res, data, message, 201);
export const paged = (res, { items, total, page, limit }) =>
  res.json({ success: true, data: items, meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) } });
export function sendFile(res, { buffer, filename, type }) {
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^\w.-]+/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return sendBuffer(res, buffer);
}
