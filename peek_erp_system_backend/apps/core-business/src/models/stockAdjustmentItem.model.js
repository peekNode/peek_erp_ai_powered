// apps/core-business/src/models/stockAdjustmentItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class StockAdjustmentItem extends Model {}

StockAdjustmentItem.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    adjustment_item_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    stock_adjustment_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    stock_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    adjustment_type: {
      type: DataTypes.ENUM('increase', 'decrease'),
      allowNull: false,
    },
    purchase_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'StockAdjustmentItem',
    tableName: 'stock_adjustment_items',
    underscored: true,
    timestamps: false,
  },
);

module.exports = StockAdjustmentItem;
