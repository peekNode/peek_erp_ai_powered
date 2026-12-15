const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class PermissionGroup extends Model {}

PermissionGroup.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    name: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    description: { type: DataTypes.STRING(255), allowNull: true },
  },
  {
    sequelize,
    modelName: 'PermissionGroup',
    tableName: 'permission_groups',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['name'] }],
  },
);

module.exports = PermissionGroup;
