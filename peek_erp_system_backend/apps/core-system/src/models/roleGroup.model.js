const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class RoleGroup extends Model {}

RoleGroup.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    role_uuid: { type: DataTypes.UUID, allowNull: false },
    group_uuid: { type: DataTypes.UUID, allowNull: false },
  },
  {
    sequelize,
    modelName: 'RoleGroup',
    tableName: 'role_groups',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['role_uuid'] },
      { fields: ['group_uuid'] },
      { unique: true, fields: ['role_uuid', 'group_uuid'], name: 'unique_role_group' },
    ],
  },
);

module.exports = RoleGroup;
