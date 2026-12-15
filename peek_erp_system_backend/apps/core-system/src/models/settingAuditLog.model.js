const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * Matches migration `setting_audit_log`: scope + scope_id (not business_uuid columns).
 * setting_id column ↔ attribute `setting_uuid` via field mapping.
 */
class SettingAuditLog extends Model {}

SettingAuditLog.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    setting_audit_log_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    /** Duplicate id column required by legacy schema — same value as uuid on insert */
    rowId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'id',
    },
    setting_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'setting_id',
    },
    scope: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    scope_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    old_value: { type: DataTypes.TEXT, allowNull: true },
    new_value: { type: DataTypes.TEXT, allowNull: true },
    changed_by: { type: DataTypes.UUID, allowNull: false },
    changed_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: { type: DataTypes.DATE, allowNull: true },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_at: { type: DataTypes.DATE, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'SettingAuditLog',
    tableName: 'setting_audit_log',
    timestamps: false,
    indexes: [{ fields: ['setting_id', 'changed_by'] }],
  },
);

module.exports = SettingAuditLog;
