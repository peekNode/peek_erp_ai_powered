// apps/core-business/src/models/stockMovement.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class StockMovement extends Model {}

StockMovement.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    movement_code: {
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
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    movement_type: {
      type: DataTypes.ENUM('sale', 'purchase', 'adjustment', 'transfer'),
      allowNull: false,
    },
    movement_direction: {
      type: DataTypes.ENUM('in', 'out'),
      allowNull: false,
    },
    quantity: {
      type: DataTypes.DECIMAL(12, 3),
      allowNull: false,
      validate: { min: 0.01 },
    },
    reference_type: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    reference_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    remarks: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'StockMovement',
    tableName: 'stock_movements',
    underscored: true,
    timestamps: false, // Using fixed created_at
  },
);

module.exports = StockMovement;
