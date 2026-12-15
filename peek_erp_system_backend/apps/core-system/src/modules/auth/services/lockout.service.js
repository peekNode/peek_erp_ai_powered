const LockoutPolicy = require('../policies/lockout.policy');

class LockoutService {
  constructor() {
    throw new Error('LockoutPolicy is a static class and cannot be instantiated');
  }

  static shouldLock(failedCount) {
    return failedCount >= LOCKOUT_THRESHOLD;
  }

  static lockUntil() {
    return new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
  }

  static async recordFailedAttempt(security) {
    security.failed_login_count += 1;
    security.last_failed_login_attempt = new Date();

    if (LockoutPolicy.shouldLock(security.failed_login_count)) {
      security.lockout_until = LockoutPolicy.lockUntil();
    }

    await security.save();

    // 🔔 Security Notification Trigger
    if (security.failed_login_count === 5) {
      const NotificationClient = require('../../../services/notification-client.service');
      const { User } = require('../../../models');
      const user = await User.findByPk(security.user_uuid);

      NotificationClient.sendToRoles(['Super Admin', 'Admin'], {
        title: 'Security Alert: Failed Logins',
        message: `User ${user ? user.email : 'Unknown'} has made 5 incorrect login attempts. Account may be locked.`,
        channels: ['push'],
        meta: {
          event: 'security_lockout',
          user_uuid: security.user_uuid,
          email: user?.email,
        },
      });
    }
  }

  static async resetAttempts(security) {
    if (!security) throw new Error('Invalid security object');
    security.failed_login_count = 0;
    security.lockout_until = null;
    await security.save();
  }
}

module.exports = LockoutService;
