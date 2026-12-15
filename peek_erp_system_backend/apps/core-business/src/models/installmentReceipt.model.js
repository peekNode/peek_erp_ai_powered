// apps/core-business/src/models/installmentReceipt.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * InstallmentReceipt — money received for a hire-purchase contract. One receipt can settle
 * arrears, the instalment of this month and a part of the coming ones; `lines` keeps the division.
 */
class InstallmentReceipt extends Model {}

const money = (extra = {}) => ({ type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0, ...extra });

InstallmentReceipt.init(
  {
    uuid: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    receipt_code: { type: DataTypes.STRING(30), allowNull: false },
    business_id: { type: DataTypes.UUID, allowNull: false },
    branch_id: { type: DataTypes.UUID, allowNull: true },
    contract_uuid: { type: DataTypes.UUID, allowNull: false },
    amount: money(),
    principal_amount: money(),
    interest_amount: money(),
    tax_amount: money(),
    advance_amount: money(),
    balance_after: money(),
    payment_method: { type: DataTypes.STRING(20), allowNull: false },
    bank_uuid: { type: DataTypes.UUID, allowNull: true },
    transaction_ref: { type: DataTypes.STRING(60), allowNull: true },
    lines: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    received_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    created_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'InstallmentReceipt',
    tableName: 'installment_receipts',
    underscored: true,
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'uq_installment_receipts_receipt_code', unique: true, fields: ['business_id', 'receipt_code'] },
      { fields: ['contract_uuid'] },
    ],
  },
);

module.exports = InstallmentReceipt;
