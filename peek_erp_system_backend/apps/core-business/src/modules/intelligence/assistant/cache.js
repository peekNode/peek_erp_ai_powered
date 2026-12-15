'use strict';

/** Small in-memory cache with expiry. Keys must contain the tenant and its access scope. */
class TtlCache {
  constructor(max = 500) {
    this.max = max;
    this.map = new Map();
  }

  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires > Date.now()) return hit.value;
    this.map.delete(key);
    return undefined;
  }

  set(key, value, ttlMs) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { value, expires: Date.now() + ttlMs });
  }

  clear() {
    this.map.clear();
  }
}

module.exports = TtlCache;
