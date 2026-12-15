// apps/core-business/src/models/cashTransaction.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class CashTransaction extends Model {}

CashTransaction.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    transaction_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    transaction_type: {
      type: DataTypes.ENUM('in', 'out'),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    connected_party_type: {
      type: DataTypes.ENUM('supplier', 'customer', 'employee', 'other'),
      allowNull: true,
    },
    connected_party_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    reason: {
      type: DataTypes.STRING(255),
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
    modelName: 'CashTransaction',
    tableName: 'cash_transactions',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = CashTransaction;
