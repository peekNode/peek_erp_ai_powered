// apps/core-business/src/models/installmentPayment.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * InstallmentPayment — one row per monthly installment in a contract's schedule.
 * Generated automatically when a contract is created.
 */
class InstallmentPayment extends Model {}

InstallmentPayment.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    contract_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    payment_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: '1-based sequential installment number',
    },
    due_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'paid', 'overdue'),
      defaultValue: 'pending',
    },
    paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    paid_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
      comment: 'Paid so far for the instalment itself, without arrears interest and tax',
    },
    arrears_interest: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
      comment: 'Arrears interest charged up to interest_upto',
    },
    arrears_interest_paid: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    arrears_tax: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
      comment: 'Special tax charged on the arrears interest',
    },
    arrears_tax_paid: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    interest_upto: { type: DataTypes.DATEONLY, allowNull: true },
    payment_method: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    transaction_ref: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'InstallmentPayment',
    tableName: 'installment_payments',
    underscored: true,
    timestamps: true,
    paranoid: false,
    indexes: [
      { fields: ['contract_uuid', 'payment_number'], unique: true },
      { fields: ['status', 'due_date'] },
    ],
  },
);

module.exports = InstallmentPayment;
