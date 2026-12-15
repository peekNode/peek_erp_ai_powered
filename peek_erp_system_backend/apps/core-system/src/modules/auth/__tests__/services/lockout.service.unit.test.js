// src/modules/auth/__tests__/lockout.service.unit.test.js

const LockoutService = require('../../services/lockout.service');
const LockoutPolicy = require('../../policies/lockout.policy');

// Mock the policy
jest.mock('../../policies/lockout.policy', () => ({
  shouldLock: jest.fn(),
  lockUntil: jest.fn(), // <-- add this
}));

describe('LockoutService', () => {
  let mockSecurity;

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock security model instance
    mockSecurity = {
      failed_login_count: 0,
      last_failed_login_attempt: null,
      lockout_until: null,
      save: jest.fn().mockResolvedValue(undefined),
    };

    // Default policy behavior
    LockoutPolicy.shouldLock.mockReturnValue(false);
    LockoutPolicy.lockUntil.mockReturnValue(new Date('2026-03-05T12:30:00.000Z')); // return a valid date
  });

  describe('recordFailedAttempt(security)', () => {
    it('should increment failed_login_count by 1', async () => {
      await LockoutService.recordFailedAttempt(mockSecurity);

      expect(mockSecurity.failed_login_count).toBe(1);
      expect(mockSecurity.save).toHaveBeenCalledTimes(1);
    });

    it('should set lockout_until when shouldLock returns true', async () => {
      LockoutPolicy.shouldLock.mockReturnValue(true);
      const lockDate = new Date('2026-03-05T13:00:00.000Z');
      LockoutPolicy.lockUntil.mockReturnValue(lockDate);

      await LockoutService.recordFailedAttempt(mockSecurity);

      expect(mockSecurity.lockout_until).toBe(lockDate);
      expect(LockoutPolicy.lockUntil).toHaveBeenCalledTimes(1);
    });

    it('should call save exactly once even if locking occurs', async () => {
      LockoutPolicy.shouldLock.mockReturnValue(true);

      await LockoutService.recordFailedAttempt(mockSecurity);

      expect(mockSecurity.save).toHaveBeenCalledTimes(1);
    });

    it('should handle already locked account (still increments count)', async () => {
      mockSecurity.failed_login_count = 5;
      mockSecurity.lockout_until = new Date('2026-03-05T14:00:00.000Z');

      LockoutPolicy.shouldLock.mockReturnValue(true);

      await LockoutService.recordFailedAttempt(mockSecurity);

      expect(mockSecurity.failed_login_count).toBe(6);
      expect(mockSecurity.lockout_until).not.toBeNull();
    });
  });

  describe('resetAttempts(security)', () => {
    it('should reset failed_login_count and lockout_until', async () => {
      mockSecurity.failed_login_count = 5;
      mockSecurity.lockout_until = new Date();

      await LockoutService.resetAttempts(mockSecurity);

      expect(mockSecurity.failed_login_count).toBe(0);
      expect(mockSecurity.lockout_until).toBeNull();
    });
  });

  describe('Error handling', () => {
    it('should re-throw save errors', async () => {
      const dbError = new Error('Database connection lost');
      mockSecurity.save.mockRejectedValueOnce(dbError);

      await expect(LockoutService.recordFailedAttempt(mockSecurity)).rejects.toThrow(
        'Database connection lost',
      );

      mockSecurity.save.mockRejectedValueOnce(dbError);

      await expect(LockoutService.resetAttempts(mockSecurity)).rejects.toThrow(
        'Database connection lost',
      );
    });

    it('should throw if security object is null/undefined', async () => {
      await expect(LockoutService.recordFailedAttempt(null)).rejects.toThrow();
      await expect(LockoutService.resetAttempts(undefined)).rejects.toThrow();
    });
  });
});
