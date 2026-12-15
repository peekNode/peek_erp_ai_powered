const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class RolesHierarchy extends Model {}

RolesHierarchy.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    parent_role_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    child_role_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'RolesHierarchy',
    tableName: 'roles_hierarchy',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['role_uuid'] },
      { fields: ['child_role_uuid'] },
      {
        unique: true,
        fields: ['role_uuid', 'child_role_uuid'],
        name: 'unique_parent_child',
      },
    ],
  },
);

module.exports = RolesHierarchy;
