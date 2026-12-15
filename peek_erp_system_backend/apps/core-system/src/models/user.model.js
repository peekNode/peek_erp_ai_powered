const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class User extends Model {}

User.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    user_code: {
      type: DataTypes.STRING(30),
      unique: true,
      allowNull: false,
    },
    username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    email: {
      type: DataTypes.STRING(150),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
    },
    first_name: { type: DataTypes.STRING(100), allowNull: false },
    last_name: { type: DataTypes.STRING(100), allowNull: false },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    // Business this user belongs to; NULL for platform accounts (system/super admin/admin)
    business_uuid: { type: DataTypes.UUID, allowNull: true },
    account_type: {
      type: DataTypes.ENUM('internal', 'external', 'system'),
      allowNull: false,
      validate: {
        isIn: [['internal', 'external', 'system']],
      },
    },
    status: {
      type: DataTypes.ENUM('active', 'inactive', 'locked'),
      defaultValue: 'active',
      validate: {
        isIn: [['active', 'inactive', 'locked']],
      },
    },
    is_deleted: { type: DataTypes.BOOLEAN, defaultValue: false },
    created_by: { type: DataTypes.UUID, allowNull: true },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
  },
);

User.beforeValidate(async (user) => {
  if (!user.user_code) {
    const [[{ nextval }]] = await sequelize.query("SELECT nextval('user_code_seq')");
    user.user_code = `USR-${String(nextval).padStart(8, '0')}`;
  }
});

module.exports = User;
