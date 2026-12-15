// apps/core-business/src/models/nonStockSaleItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class NonStockSaleItem extends Model {}

NonStockSaleItem.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sales_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    unit: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    cost_per_unit: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    discount_per_unit: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
      validate: { min: 0 },
    },
    selling_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0 },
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
    modelName: 'NonStockSaleItem',
    tableName: 'non_stock_sale_items',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = NonStockSaleItem;
