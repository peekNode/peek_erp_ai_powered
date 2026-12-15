const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');
class BusinessSetting extends Model {}

BusinessSetting.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    // DB columns from migration: setting_id, business_id (FK to settings.uuid / business.uuid)
    setting_uuid: { type: DataTypes.UUID, allowNull: false, field: 'setting_id' },
    business_uuid: { type: DataTypes.UUID, allowNull: false, field: 'business_id' },
    value: { type: DataTypes.TEXT, allowNull: true },
    version: { type: DataTypes.INTEGER, defaultValue: 1 },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    modelName: 'BusinessSetting',
    tableName: 'business_setting',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    // Indexes live in DB migrations (setting_id / business_id columns)
  },
);

module.exports = BusinessSetting;
