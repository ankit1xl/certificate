import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Tests set everything themselves and must never pick up real credentials.
if (process.env.NODE_ENV !== 'test') dotenv.config({ quiet: true });

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const optional = z.string().trim().optional().transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5070),
  MONGODB_URI: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  IP_HASH_SECRET: z.string().min(16, 'must be at least 16 characters'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().positive().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().positive().default(7),
  APP_URL: z.url().transform((u) => u.replace(/\/+$/, '')),
  CORS_ORIGINS: z.string().default(''),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  STORAGE_DIR: z.string().default('storage'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  MAX_IMPORT_ROWS: z.coerce.number().int().positive().default(5000),
  RAZORPAY_KEY_ID: optional,
  RAZORPAY_KEY_SECRET: optional,
  RAZORPAY_WEBHOOK_SECRET: optional,
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: optional,
  SMTP_PASS: optional,
  MAIL_FROM: optional,
  CRON_SECRET: optional.refine((v) => !v || v.length >= 16, 'must be at least 16 characters'),
  BLOB_READ_WRITE_TOKEN: optional,
  BLOB_STORE_ID: optional,
  GLOBAL_SEARCH: z.string().trim().default('true').transform((v) => v.toLowerCase() !== 'false'),
  API_DOCS: z.string().trim().default('true').transform((v) => v.toLowerCase() !== 'false'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment configuration (see .env.example):\n${lines.join('\n')}`);
}

const env = parsed.data;
// Set by Vercel, and by serverless.js. There the app runs as many short-lived copies without a lasting disk.
const onVercel = process.env.VERCEL === '1';
export default Object.freeze({
  ...env,
  onVercel,
  // Vercel replaces X-Forwarded-For with the visitor's real address, so exactly one hop is trusted and nobody can forge theirs.
  TRUST_PROXY: onVercel ? 1 : env.TRUST_PROXY,
  // Vercel refuses requests above 4.5 MB before they reach the app.
  MAX_UPLOAD_MB: onVercel ? Math.min(env.MAX_UPLOAD_MB, 4) : env.MAX_UPLOAD_MB,
  // A connected store signs in with BLOB_STORE_ID on Vercel; the token also works elsewhere.
  useBlob: Boolean(env.BLOB_READ_WRITE_TOKEN || (onVercel && env.BLOB_STORE_ID)),
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  storageRoot: path.resolve(root, env.STORAGE_DIR),
  frontendDist: path.resolve(root, '..', 'frontend', 'dist'),
  corsOrigins: [new URL(env.APP_URL).origin, ...env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)],
});
