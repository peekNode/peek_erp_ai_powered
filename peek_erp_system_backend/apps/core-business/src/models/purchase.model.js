// apps/core-business/src/models/purchase.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class Purchase extends Model {}

Purchase.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    purchase_no: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    supplier_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    total_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    total_discount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    gross_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(
        'draft',
        'ordered',
        'received',
        'cancelled',
        'returned',
        'partially_returned',
      ),
      defaultValue: 'ordered',
    },
    purchased_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    updated_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    deleted_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'Purchase',
    tableName: 'purchases',
    indexes: [
      { name: 'uq_purchases_purchase_no', unique: true, fields: ['business_id', 'purchase_no'] },
    ],
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = Purchase;
