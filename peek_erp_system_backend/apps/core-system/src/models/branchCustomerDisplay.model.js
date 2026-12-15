const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class BranchCustomerDisplay extends Model {}

BranchCustomerDisplay.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    branch_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    branding_image_url: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    carousel_interval_ms: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 8000,
      validate: { min: 1000, max: 600000 },
    },
    created_by: { type: DataTypes.UUID, allowNull: true },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'BranchCustomerDisplay',
    tableName: 'branch_customer_display',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['branch_uuid', 'enabled'] }],
  },
);

module.exports = BranchCustomerDisplay;
