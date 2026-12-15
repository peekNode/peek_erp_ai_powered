// apps/core-business/src/models/currentStock.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class CurrentStock extends Model {}

CurrentStock.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    stock_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    expiry_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    purchase_price: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    selling_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    min_price: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    last_price: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    available_quantity: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0.0,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'CurrentStock',
    tableName: 'current_stocks',
    underscored: true,
    timestamps: true,
  },
);

module.exports = CurrentStock;
