import crypto from 'node:crypto';
import env from '../config/env.js';

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
export const hmacSha256 = (body, secret) => crypto.createHmac('sha256', secret).update(body).digest('hex');
export const hashIp = (ip) => (ip ? hmacSha256(ip, env.IP_HASH_SECRET).slice(0, 24) : undefined);
export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Crockford base32: no I, L, O or U, so IDs are easy to read off paper. 32 symbols = no modulo bias.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const randomCode = (length) => Array.from(crypto.randomBytes(length), (b) => ALPHABET[b & 31]).join('');
export const newCertificateId = (date = new Date()) => `CERT-${date.getUTCFullYear()}-${randomCode(8)}`;
export const newOrderRef = () => `ORD-${randomCode(10)}`;
