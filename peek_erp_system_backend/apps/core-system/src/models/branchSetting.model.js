const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class BranchSetting extends Model {}

BranchSetting.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    setting_uuid: { type: DataTypes.UUID, allowNull: false },
    business_uuid: { type: DataTypes.UUID, allowNull: false },
    branch_uuid: { type: DataTypes.UUID, allowNull: false },
    value: { type: DataTypes.TEXT, allowNull: true },
    version: { type: DataTypes.INTEGER, defaultValue: 1 },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    modelName: 'BranchSetting',
    tableName: 'branch_setting',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ unique: true, fields: ['branch_uuid', 'setting_uuid'] }],
  },
);

module.exports = BranchSetting;
