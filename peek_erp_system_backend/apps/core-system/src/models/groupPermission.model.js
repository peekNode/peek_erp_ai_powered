const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class GroupPermission extends Model {}

GroupPermission.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    group_uuid: { type: DataTypes.UUID, allowNull: false },
    permission_uuid: { type: DataTypes.UUID, allowNull: false },
  },
  {
    sequelize,
    modelName: 'GroupPermission',
    tableName: 'group_permissions',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['group_uuid'] },
      { fields: ['permission_uuid'] },
      { unique: true, fields: ['group_uuid', 'permission_uuid'], name: 'unique_group_permission' },
    ],
  },
);

module.exports = GroupPermission;
