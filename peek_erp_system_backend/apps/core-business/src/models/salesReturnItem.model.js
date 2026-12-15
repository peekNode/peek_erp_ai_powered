// apps/core-business/src/models/salesReturnItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class SalesReturnItem extends Model {}

SalesReturnItem.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sales_return_items_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    sales_return_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    stock_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: 'CurrentStock batch being returned — used to add qty back',
    },
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: 'Denormalized product reference for historical lookups',
    },
    product_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    unit_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    return_reason: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    condition_status: {
      type: DataTypes.ENUM('good', 'damaged', 'expired', 'defective'),
      allowNull: false,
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
    modelName: 'SalesReturnItem',
    tableName: 'sales_return_items',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = SalesReturnItem;
