const axios = require('axios');
const { User, UserRole, Role } = require('../models');
const logger = require('../globals/logger');

const PLATFORM_ROLES = ['Super Admin', 'Admin'];

class NotificationClient {
  /**
   * Active users with built-in roles. Roles of a business, such as Owner, are only looked for
   * inside `businessUuid`; a custom role that happens to have the same name does not count.
   */
  static async findRecipients(roleNames, businessUuid) {
    const roles = Array.isArray(roleNames) ? roleNames : [roleNames];
    const userRoles = await UserRole.findAll({
      where: { is_active: true, is_deleted: false },
      include: [
        { model: Role, as: 'role', where: { name: roles, is_active: true } },
        { model: User, as: 'user', where: { is_deleted: false, status: 'active' } },
      ],
    });
    const found = userRoles.filter(
      (ur) =>
        ur.role.role_type !== 'custom' &&
        (PLATFORM_ROLES.includes(ur.role.name) ||
          (businessUuid && ur.user.business_uuid === businessUuid)),
    );
    return [...new Map(found.map((ur) => [ur.user_uuid, ur.user])).values()];
  }

  /**
   * Send a notification to specific roles
   * @param {string|string[]} roleNames
   * @param {Object} payload { title, message, meta }
   * @param {string} [businessUuid] Roles of a business, such as Owner, are only reached inside this business
   * @returns {Promise<number>} how many users it was handed over for
   */
  static async sendToRoles(roleNames, payload, businessUuid) {
    try {
      const users = await NotificationClient.findRecipients(roleNames, businessUuid);
      if (users.length === 0) {
        logger.warn(`No active users found for roles: ${[].concat(roleNames).join(', ')}`);
        return 0;
      }
      const sent = await Promise.all(
        users.map((user) =>
          NotificationClient.sendInternal({ ...payload, target: { user_uuid: user.uuid } }),
        ),
      );
      const reached = sent.filter(Boolean).length;
      logger.info(`Dispatched notifications to ${reached} of ${users.length} users`);
      return reached;
    } catch (error) {
      logger.error('Failed to dispatch role-based notifications:', error);
      return 0;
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
      return false;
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
          timeout: 5000,
        },
      );
      return true;
    } catch (error) {
      const errorDetail = error.response
        ? `Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`
        : error.message;
      logger.error(
        `Notification dispatch failed for user ${payload.target?.user_uuid}: ${errorDetail}`,
      );
      return false;
    }
  }
}

module.exports = NotificationClient;
