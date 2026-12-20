// apps/core-business/src/models/purchaseItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class PurchaseItem extends Model {}

PurchaseItem.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    purchase_item_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    purchase_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    stock_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
      validate: { min: 0.01 },
    },
    discount_per_item: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
    },
    purchase_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    price_code: {
      type: DataTypes.STRING(50),
      allowNull: true,
      comment: 'Encoded purchase price using internal cipher (e.g. 1250 → YZCX)',
    },
    selling_price: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    min_price: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    last_price: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    expiry_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'PurchaseItem',
    tableName: 'purchase_items',
    underscored: true,
    timestamps: false,
  },
);

module.exports = PurchaseItem;
