'use strict';

/**
 * Per-user and per-business request limits (sliding minute). The gateway limiter is off
 * outside production, and neither knows about businesses. In memory: one counter per
 * service instance.
 */

const { LIMITS } = require('../config');

const hits = new Map();

function take(key, max, now) {
  const recent = (hits.get(key) || []).filter((t) => now - t < 60_000);
  const ok = recent.length < max;
  if (ok) recent.push(now);
  hits.set(key, recent);
  return ok;
}

function allowRequest({ businessId, userId }, now = Date.now()) {
  if (hits.size > 10_000) hits.clear();
  return (
    take(`u:${userId}`, LIMITS.requestsPerMinutePerUser, now) &&
    take(`b:${businessId}`, LIMITS.requestsPerMinutePerBusiness, now)
  );
}

module.exports = { allowRequest, reset: () => hits.clear() };
