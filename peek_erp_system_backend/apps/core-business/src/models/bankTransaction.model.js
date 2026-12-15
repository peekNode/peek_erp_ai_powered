// apps/core-business/src/models/bankTransaction.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class BankTransaction extends Model {}

BankTransaction.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    transaction_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    bank_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    transaction_type: {
      type: DataTypes.ENUM('credit', 'debit'),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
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
    reason: {
      type: DataTypes.STRING(255),
      allowNull: true,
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
    modelName: 'BankTransaction',
    tableName: 'bank_transactions',
    indexes: [
      { name: 'uq_bank_transactions_transaction_code', unique: true, fields: ['business_id', 'transaction_code'] },
    ],
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = BankTransaction;
