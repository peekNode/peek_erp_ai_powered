// apps/core-business/src/models/purchaseReturnItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class PurchaseReturnItem extends Model {}

PurchaseReturnItem.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    purchase_return_item_id: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    purchase_return_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    product_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    quantity: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    unit_cost: {
      type: DataTypes.DECIMAL(15, 2),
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
    modelName: 'PurchaseReturnItem',
    tableName: 'purchase_return_items',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = PurchaseReturnItem;
