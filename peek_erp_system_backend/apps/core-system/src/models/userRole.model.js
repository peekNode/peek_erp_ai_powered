const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class UserRole extends Model {}

UserRole.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    user_uuid: { type: DataTypes.UUID, allowNull: false },
    role_uuid: { type: DataTypes.UUID, allowNull: false },
    branch_uuid: { type: DataTypes.UUID, allowNull: true },
    assigned_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW, allowNull: false },
    assigned_by: { type: DataTypes.UUID, allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    is_deleted: { type: DataTypes.BOOLEAN, defaultValue: false },
  },
  {
    sequelize,
    modelName: 'UserRole',
    tableName: 'user_roles',
    timestamps: true, // enable timestamps
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at', // optional, only needed for paranoid (soft delete)
    paranoid: false, // change to true if you want soft deletes
    indexes: [{ fields: ['user_uuid'] }, { fields: ['role_uuid'] }, { fields: ['branch_uuid'] }],
    uniqueKeys: {
      unique_user_role_branch: {
        fields: ['user_uuid', 'role_uuid', 'branch_uuid'],
      },
    },
  },
);

module.exports = UserRole;
