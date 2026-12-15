const { randomUUID } = require('crypto');
const { SettingAuditLog } = require('../../../models');

class AuditService {
  /**
   * Log a setting value change.
   * @param {object} logData - { setting_uuid, business_uuid?, branch_uuid?, user_uuid?, old_value, new_value }
   */
  static async logChange(logData, changerUuid) {
    const { setting_uuid, business_uuid, branch_uuid, user_uuid, old_value, new_value } = logData;

    let scope;
    let scope_id;
    if (user_uuid) {
      scope = 'user';
      scope_id = user_uuid;
    } else if (branch_uuid) {
      scope = 'branch';
      scope_id = branch_uuid;
    } else if (business_uuid) {
      scope = 'business';
      scope_id = business_uuid;
    } else {
      scope = 'business';
      scope_id = changerUuid;
    }

    const id = randomUUID();

    return await SettingAuditLog.create(
      {
        uuid: id,
        rowId: id,
        setting_uuid,
        scope,
        scope_id,
        old_value: old_value == null ? null : String(old_value),
        new_value: new_value == null ? null : String(new_value),
        changed_by: changerUuid,
        changed_at: new Date(),
      },
      { userId: changerUuid },
    );
  }

  /**
   * Get audit logs for a setting definition.
   */
  static async getLogsForSetting(settingUuid) {
    return await SettingAuditLog.findAll({
      where: { setting_uuid: settingUuid },
      include: [
        { association: 'changer', attributes: ['uuid', 'first_name', 'last_name', 'email'] },
      ],
      order: [['changed_at', 'DESC']],
      limit: 100,
    });
  }
}

module.exports = AuditService;
