import RateLimit from '../models/RateLimit.js';
import { isDuplicateKey } from './AppError.js';
import { hashIp } from './crypto.js';

/** A store for express-rate-limit that keeps its counters in MongoDB, so all copies of the app count together. */
export default class SharedLimitStore {
  localKeys = false;

  constructor(name) { this.prefix = `${name}:`; }

  init({ windowMs }) { this.windowMs = windowMs; }

  id(key) { return this.prefix + hashIp(key); }

  async increment(key, retry = true) {
    const open = { $gt: ['$resetAt', '$$NOW'] };
    // One atomic step: count within the window, or start a new one. TTL only tidies up; it may run a minute late.
    const step = [{ $set: { hits: { $cond: [open, { $add: ['$hits', 1] }, 1] }, resetAt: { $cond: [open, '$resetAt', { $add: ['$$NOW', this.windowMs] }] } } }];
    try {
      const { hits, resetAt } = await RateLimit.findOneAndUpdate({ _id: this.id(key) }, step, { upsert: true, returnDocument: 'after', updatePipeline: true }).lean();
      return { totalHits: hits, resetTime: resetAt };
    } catch (err) {
      if (retry && isDuplicateKey(err)) return this.increment(key, false); // two first requests at the same moment
      throw err;
    }
  }

  /** How many are counted now, without adding one. */
  async hits(key) {
    const row = await RateLimit.findOne({ _id: this.id(key), resetAt: { $gt: new Date() } }).lean();
    return row?.hits ?? 0;
  }

  async decrement(key) { await RateLimit.updateOne({ _id: this.id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } }); }

  async resetKey(key) { await RateLimit.deleteOne({ _id: this.id(key) }); }
}
