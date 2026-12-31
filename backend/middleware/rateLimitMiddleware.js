import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';
import { noted } from '../utils/noted.js';
import SharedLimitStore from '../utils/sharedLimitStore.js';

/** Give a limiter that protects against guessing or spam a `shared` name: on Vercel its counters then live in the database. */
export const limiter = (minutes, limit, message, { shared, keyGenerator, skip } = {}) => noted(rateLimit({
  windowMs: minutes * 60_000, limit: env.isTest ? 10_000 : limit, standardHeaders: 'draft-7', legacyHeaders: false, ...(keyGenerator && { keyGenerator }), ...(skip && { skip }),
  ...(shared && env.onVercel && { store: new SharedLimitStore(shared) }),
  handler: (_req, res) => res.status(429).json({ success: false, message, code: 'RATE_LIMITED' }),
}), { limit: { requests: limit, seconds: minutes * 60, each: Boolean(keyGenerator) } });
// A class behind one internet connection sends many watch reports, so those are counted for each student instead.
const isWatchReport = (req) => req.method === 'POST' && /^\/students\/courses\/[a-f\d]{24}\/materials\/[a-f\d]{24}\/watch\/?$/i.test(req.path);
export const apiLimiter = limiter(15, 1500, 'Too many requests. Wait a few minutes and try again.', { skip: isWatchReport });
export const watchLimiter = limiter(15, 600, 'Too many watch reports. Wait a few minutes and try again.', { keyGenerator: (req) => String(req.user._id) });
export const authLimiter = limiter(15, 30, 'Too many attempts. Wait 15 minutes and try again.', { shared: 'auth' });
export const verifyLimiter = limiter(1, 20, 'Too many verification requests. Wait a minute and try again.', { shared: 'verify' });
export const formLimiter = limiter(60, 10, 'You have sent several forms already. Try again in an hour.', { shared: 'form' });
/** 30 searches per 10 seconds for each signed-in person. The library adds Retry-After. */
export const searchLimiter = noted(rateLimit({
  windowMs: 10_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => String(req.user._id),
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many searches. Try again in a few seconds.', code: 'RATE_LIMITED' }),
}), { limit: { requests: 30, seconds: 10, each: true } });
