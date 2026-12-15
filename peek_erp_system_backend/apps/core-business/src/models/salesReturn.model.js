// apps/core-business/src/models/salesReturn.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class SalesReturn extends Model {}

SalesReturn.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sales_return_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    sales_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    customer_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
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
    refund_method: {
      type: DataTypes.ENUM('cash', 'bank_transfer', 'credit_note', 'wallet'),
      allowNull: false,
    },
    refund_status: {
      type: DataTypes.ENUM('pending', 'processed', 'failed'),
      defaultValue: 'pending',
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
    modelName: 'SalesReturn',
    tableName: 'sales_returns',
    indexes: [
      { name: 'uq_sales_returns_sales_return_code', unique: true, fields: ['business_id', 'sales_return_code'] },
    ],
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = SalesReturn;
