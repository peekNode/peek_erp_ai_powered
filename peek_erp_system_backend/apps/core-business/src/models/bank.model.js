// apps/core-business/src/models/bank.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class Bank extends Model {}

Bank.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    bank_code: {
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
    account_number: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    account_holder_name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    bank_name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    branch_name: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    branch_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    account_type: {
      type: DataTypes.ENUM('savings', 'current', 'corporate', 'other'),
      allowNull: false,
    },
    current_balance: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    is_cheque_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    is_card_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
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
    modelName: 'Bank',
    tableName: 'banks',
    indexes: [
      { name: 'uq_banks_bank_code', unique: true, fields: ['business_id', 'bank_code'] },
    ],
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = Bank;
