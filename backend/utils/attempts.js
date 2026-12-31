import SharedLimitStore from './sharedLimitStore.js';

/**
 * Counts attempts per person or address (not per visitor) in the database, so every copy of the app agrees.
 * Keys are stored hashed.
 */
export default class Attempts {
  constructor(name, limit, minutes) {
    this.limit = limit;
    this.store = new SharedLimitStore(name);
    this.store.init({ windowMs: minutes * 60_000 });
  }

  /** Records one attempt and says whether it is still within the limit. */
  async allow(key) { return (await this.store.increment(key)).totalHits <= this.limit; }

  async isOver(key) { return (await this.store.hits(key)) >= this.limit; }

  clear(key) { return this.store.resetKey(key); }
}
