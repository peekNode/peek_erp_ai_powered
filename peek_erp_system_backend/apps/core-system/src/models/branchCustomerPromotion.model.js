const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class BranchCustomerPromotion extends Model {}

BranchCustomerPromotion.init(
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
    },
    image_url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    sort_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    created_by: { type: DataTypes.UUID, allowNull: true },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'BranchCustomerPromotion',
    tableName: 'branch_customer_promotion',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['branch_uuid', 'is_active', 'sort_order'] }],
  },
);

module.exports = BranchCustomerPromotion;
