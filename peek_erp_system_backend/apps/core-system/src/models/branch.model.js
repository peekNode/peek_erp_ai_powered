const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class Branch extends Model {}

Branch.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    branch_code: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    business_uuid: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING(150), allowNull: false },
    branch_type: {
      type: DataTypes.ENUM('main_branch', 'sub_branch', 'warehouse', 'others'),
      allowNull: true,
      validate: {
        isIn: {
          args: [['main_branch', 'sub_branch', 'warehouse', 'others']],
          msg: 'branch_type must be one of: main_branch, sub_branch, warehouse, others',
        },
      },
    },
    is_head_office: { type: DataTypes.BOOLEAN, defaultValue: false },
    phone: { type: DataTypes.STRING(20), allowNull: true },
    email: { type: DataTypes.STRING(150), allowNull: true },
    timezone: { type: DataTypes.STRING(50), allowNull: true },
    latitude: { type: DataTypes.DECIMAL(10, 8), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(11, 8), allowNull: true },
    address_line_1: { type: DataTypes.STRING(200), allowNull: false },
    address_line_2: { type: DataTypes.STRING(200), allowNull: true },
    city: { type: DataTypes.STRING(100), allowNull: false },
    state: { type: DataTypes.STRING(100), allowNull: true },
    country: { type: DataTypes.STRING(100), allowNull: false },
    postal_code: { type: DataTypes.STRING(20), allowNull: true },
    status: { type: DataTypes.ENUM('active', 'inactive'), defaultValue: 'active' },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Branch',
    tableName: 'branches',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['business_uuid', 'status'] }],
  },
);

Branch.beforeValidate(async (branch) => {
  if (!branch.branch_code) {
    const [[{ nextval }]] = await sequelize.query("SELECT nextval('branch_code_seq')");
    branch.branch_code = `BRN-${String(nextval).padStart(8, '0')}`;
  }
});

module.exports = Branch;
