const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class SettingsCategory extends Model {}

SettingsCategory.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'SettingsCategory',
    tableName: 'settings_category',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['name'] }],
  },
);

module.exports = SettingsCategory;
