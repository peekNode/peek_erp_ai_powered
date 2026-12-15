const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class Role extends Model {}

Role.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    role_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.STRING(255), allowNull: true },
    role_type: {
      type: DataTypes.ENUM('system', 'super_admin', 'admin', 'owner', 'branch_manager', 'custom'),
      allowNull: false,
      validate: {
        isIn: [['system', 'super_admin', 'admin', 'owner', 'branch_manager', 'custom']],
      },
    },
    priority: { type: DataTypes.INTEGER, allowNull: true },
    // Owning business of a custom role; NULL for built-in / platform-wide roles
    business_uuid: { type: DataTypes.UUID, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Role',
    tableName: 'roles',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['role_code'] }, { fields: ['is_active'] }],
  },
);

Role.beforeValidate(async (role) => {
  if (!role.role_code) {
    const [[{ nextval }]] = await sequelize.query("SELECT nextval('role_code_seq')");
    role.role_code = `ROLE-${String(nextval).padStart(8, '0')}`;
  }
});

module.exports = Role;
