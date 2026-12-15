// apps/core-business/src/models/purchaseReturn.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class PurchaseReturn extends Model {}

PurchaseReturn.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    purchase_return_id: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    purchase_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    supplier_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    return_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    total_return_amount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    reason: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    approval_status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      defaultValue: 'pending',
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
    modelName: 'PurchaseReturn',
    tableName: 'purchase_returns',
    indexes: [
      { name: 'uq_purchase_returns_purchase_return_id', unique: true, fields: ['supplier_id', 'purchase_return_id'] },
    ],
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = PurchaseReturn;
