const { LOGIN_MAX_ATTEMPTS, LOCKOUT_DURATION_MINUTES } = require('../constants/auth.constants');

class LockoutPolicy {
  constructor() {
    throw new Error('LockoutPolicy is a static class and cannot be instantiated');
  }

  static shouldLock(failedCount) {
    const count = Number(failedCount);
    if (!Number.isFinite(count) || count < 0) return false;

    return count >= LOGIN_MAX_ATTEMPTS;
  }

  static lockUntil() {
    const now = Date.now();
    const future = now + LOCKOUT_DURATION_MINUTES * 60 * 1000;
    return new Date(future);
  }
}

module.exports = LockoutPolicy;
