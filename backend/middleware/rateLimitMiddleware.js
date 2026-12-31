import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';
import SharedLimitStore from '../utils/sharedLimitStore.js';

/** Give a limiter that protects against guessing or spam a `shared` name: on Vercel its counters then live in the database. */
export const limiter = (minutes, limit, message, { shared, keyGenerator } = {}) => rateLimit({
  windowMs: minutes * 60_000, limit: env.isTest ? 10_000 : limit, standardHeaders: 'draft-7', legacyHeaders: false, ...(keyGenerator && { keyGenerator }),
  ...(shared && env.onVercel && { store: new SharedLimitStore(shared) }),
  handler: (_req, res) => res.status(429).json({ success: false, message, code: 'RATE_LIMITED' }),
});
export const apiLimiter = limiter(15, 1500, 'Too many requests. Wait a few minutes and try again.');
export const authLimiter = limiter(15, 30, 'Too many attempts. Wait 15 minutes and try again.', { shared: 'auth' });
export const verifyLimiter = limiter(1, 20, 'Too many verification requests. Wait a minute and try again.', { shared: 'verify' });
export const formLimiter = limiter(60, 10, 'You have sent several forms already. Try again in an hour.', { shared: 'form' });
/** 30 searches per 10 seconds for each signed-in person. The library adds Retry-After. */
export const searchLimiter = rateLimit({
  windowMs: 10_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: (req) => String(req.user._id),
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many searches. Try again in a few seconds.', code: 'RATE_LIMITED' }),
});
