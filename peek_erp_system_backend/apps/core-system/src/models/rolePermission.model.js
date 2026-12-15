const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class RolePermission extends Model {}

RolePermission.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    role_uuid: { type: DataTypes.UUID, allowNull: false },
    permission_uuid: { type: DataTypes.UUID, allowNull: false },
    created_by: { type: DataTypes.UUID, allowNull: false },
  },
  {
    sequelize,
    modelName: 'RolePermission',
    tableName: 'role_permissions',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['role_uuid'] },
      { fields: ['permission_uuid'] },
      {
        unique: true,
        fields: ['role_uuid', 'permission_uuid'],
        name: 'unique_role_permission', // optional but good for clarity
      },
    ],
  },
);

module.exports = RolePermission;
