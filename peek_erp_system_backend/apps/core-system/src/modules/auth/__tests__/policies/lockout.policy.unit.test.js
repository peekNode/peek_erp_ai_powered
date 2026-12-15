// src/modules/auth/__tests__/lockout.policy.test.js

const LockoutPolicy = require('../../policies/lockout.policy'); // adjust path as needed

// Mock the constants
jest.mock('../../constants/auth.constants', () => ({
  LOGIN_MAX_ATTEMPTS: 5,
  LOCKOUT_DURATION_MINUTES: 15,
}));

describe('LockoutPolicy', () => {
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_MINUTES = 15;

  describe('shouldLock(failedCount)', () => {
    it.each([
      [0, false, '0 attempts → no lock'],
      [1, false, '1 attempt → no lock'],
      [4, false, 'just below threshold → no lock'],
      [5, true, 'exactly at threshold → lock'],
      [6, true, 'above threshold → lock'],
      [10, true, 'way above → still locked'],
    ])('should return %s when failedCount = %d (%s)', (count, expected, description) => {
      const result = LockoutPolicy.shouldLock(count);
      expect(result).toBe(expected);
    });

    it('should treat negative counts as not locked', () => {
      expect(LockoutPolicy.shouldLock(-1)).toBe(false);
      expect(LockoutPolicy.shouldLock(-999)).toBe(false);
    });

    it('should treat non-numeric / invalid input safely (coerces to number)', () => {
      expect(LockoutPolicy.shouldLock(null)).toBe(false); // → 0
      expect(LockoutPolicy.shouldLock(undefined)).toBe(false); // → 0
      expect(LockoutPolicy.shouldLock('')).toBe(false); // → 0
      expect(LockoutPolicy.shouldLock('abc')).toBe(false); // → NaN → false
      expect(LockoutPolicy.shouldLock(true)).toBe(false); // → 1 → false
      expect(LockoutPolicy.shouldLock(false)).toBe(false); // → 0
    });

    it('should be a pure function (no side effects)', () => {
      const before = LockoutPolicy.shouldLock(3);
      LockoutPolicy.shouldLock(7); // call again
      const after = LockoutPolicy.shouldLock(3);
      expect(before).toBe(after);
    });
  });

  describe('lockUntil()', () => {
    let originalNow;

    beforeEach(() => {
      // Freeze time for deterministic tests
      originalNow = Date.now;
      const frozenTime = new Date('2026-03-05T06:40:00.000Z').getTime(); // example fixed time
      jest.spyOn(global.Date, 'now').mockImplementation(() => frozenTime);
    });

    afterEach(() => {
      jest.restoreAllMocks();
      Date.now = originalNow;
    });

    it('should return a Date object', () => {
      const result = LockoutPolicy.lockUntil();
      expect(result).toBeInstanceOf(Date);
    });

    it('should set lockout time exactly LOCKOUT_DURATION_MINUTES in the future', () => {
      const now = Date.now();
      const expected = now + LOCKOUT_MINUTES * 60 * 1000;

      const result = LockoutPolicy.lockUntil();

      expect(result.getTime()).toBeGreaterThanOrEqual(expected - 1000);
      expect(result.getTime()).toBeLessThanOrEqual(expected + 1000);
    });

    it('should consistently add the correct duration from different base times', () => {
      // Test with different "now" times
      const testCases = [
        new Date('2026-03-05T23:58:00.000Z'), // near midnight
        new Date('2026-12-31T23:59:59.999Z'), // year end
        new Date('2026-01-01T00:00:00.000Z'), // year start
      ];

      for (const fakeNow of testCases) {
        jest.spyOn(global.Date, 'now').mockImplementation(() => fakeNow.getTime());

        const result = LockoutPolicy.lockUntil();
        const expected = new Date(fakeNow);
        expected.setMinutes(fakeNow.getMinutes() + LOCKOUT_MINUTES);

        expect(result.getTime()).toBeCloseTo(expected.getTime(), -2); // within ~1s
      }
    });

    it('should handle large lockout durations without overflow issues', () => {
      // Temporarily override mock for this test
      jest.resetModules();
      jest.doMock('../../constants/auth.constants', () => ({
        LOGIN_MAX_ATTEMPTS: 5,
        LOCKOUT_DURATION_MINUTES: 1440, // 24 hours
      }));

      const LockoutPolicyReloaded = require('../../policies/lockout.policy'); // reload with new mock

      const now = new Date(Date.now());
      const result = LockoutPolicyReloaded.lockUntil();

      const expected = new Date(now);
      expected.setMinutes(now.getMinutes() + 1440);

      expect(result.getDate()).not.toBe(now.getDate()); // next day
      expect(result.getTime() - now.getTime()).toBeCloseTo(1440 * 60 * 1000, -2);
    });
  });

  describe('General class characteristics', () => {
    it('should expose exactly two static methods', () => {
      const methods = Object.getOwnPropertyNames(LockoutPolicy).filter(
        (prop) => typeof LockoutPolicy[prop] === 'function' && prop !== 'length',
      );

      expect(methods).toEqual(expect.arrayContaining(['shouldLock', 'lockUntil']));
      expect(methods.length).toBe(2);
    });

    it('should not be usefully instantiable (static class)', () => {
      expect(() => new LockoutPolicy()).toThrow(); // or at least not meaningful
    });
  });
});
