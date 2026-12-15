const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class UserSetting extends Model {}

UserSetting.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    // DB columns: setting_id, business_id, branch_id, user_id
    setting_uuid: { type: DataTypes.UUID, allowNull: false, field: 'setting_id' },
    business_uuid: { type: DataTypes.UUID, allowNull: true, field: 'business_id' },
    branch_uuid: { type: DataTypes.UUID, allowNull: true, field: 'branch_id' },
    user_uuid: { type: DataTypes.UUID, allowNull: true, field: 'user_id' },
    value: { type: DataTypes.TEXT, allowNull: true, validate: { notEmpty: true } },
  },
  {
    sequelize,
    modelName: 'UserSetting',
    tableName: 'user_setting',
    timestamps: true,
    paranoid: true,
    updatedAt: 'updated_at',
    createdAt: 'created_at',
    deletedAt: 'deleted_at',
    // Use physical column names — SQLite CREATE INDEX uses these literals (see attribute `field` maps).
    indexes: [{ fields: ['user_id', 'setting_id'] }],
  },
);

module.exports = UserSetting;
