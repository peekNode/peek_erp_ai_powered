const axios = require('axios');
const { User, UserRole, Role } = require('../models');
const logger = require('../globals/logger');

const PLATFORM_ROLES = ['Super Admin', 'Admin'];

class NotificationClient {
  /**
   * Send a notification to specific roles
   * @param {string|string[]} roleNames
   * @param {Object} payload { title, message, meta }
   * @param {string} [businessUuid] Roles of a business, such as Owner, are only reached inside this business
   */
  static async sendToRoles(roleNames, payload, businessUuid) {
    try {
      const roles = Array.isArray(roleNames) ? roleNames : [roleNames];

      // Find all active users with these roles
      const userRoles = await UserRole.findAll({
        where: { is_active: true, is_deleted: false },
        include: [
          {
            model: Role,
            as: 'role',
            where: { name: roles, is_active: true },
          },
          {
            model: User,
            as: 'user',
            where: { is_deleted: false, status: 'active' },
          },
        ],
      });

      const allowed = userRoles.filter(
        (ur) =>
          PLATFORM_ROLES.includes(ur.role.name) ||
          (businessUuid && ur.user.business_uuid === businessUuid),
      );
      const userUuids = [...new Set(allowed.map((ur) => ur.user_uuid))];

      if (userUuids.length === 0) {
        logger.warn(`No active users found for roles: ${roles.join(', ')}`);
        return;
      }

      // Dispatch notifications
      const promises = userUuids.map((uuid) =>
        NotificationClient.sendInternal({
          ...payload,
          target: { user_uuid: uuid },
        }),
      );

      await Promise.allSettled(promises);
      logger.info(
        `Dispatched notifications to ${userUuids.length} users with roles: ${roles.join(', ')}`,
      );
    } catch (error) {
      logger.error('Failed to dispatch role-based notifications:', error);
    }
  }

  /**
   * Internal direct call to notification service
   */
  static async sendInternal(payload) {
    const url = process.env.NOTIFICATION_SERVICE_URL;
    const secret = process.env.GATEWAY_SECRET;

    if (!url) {
      logger.error('NOTIFICATION_SERVICE_URL not configured');
      return;
    }

    try {
      await axios.post(
        `${url}/api/v1/notifications/send`,
        {
          ...payload,
          channels: payload.channels || ['push'],
        },
        {
          headers: {
            'x-gateway-secret': secret,
            'Content-Type': 'application/json',
          },
        },
      );
    } catch (error) {
      const errorDetail = error.response
        ? `Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`
        : error.message;
      logger.error(
        `Notification dispatch failed for user ${payload.target?.user_uuid}: ${errorDetail}`,
      );
    }
  }
}

module.exports = NotificationClient;
