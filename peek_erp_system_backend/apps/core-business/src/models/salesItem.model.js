// apps/core-business/src/models/salesItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class SalesItem extends Model {}

SalesItem.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sales_item_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    sales_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    stock_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: 'Denormalized reference to Product so history survives stock batch deletion',
    },
    quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    discount_per_unit: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    selling_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'SalesItem',
    tableName: 'sales_items',
    underscored: true,
    timestamps: false, // Transactional line items don't strictly need individual timestamps
  },
);

module.exports = SalesItem;
