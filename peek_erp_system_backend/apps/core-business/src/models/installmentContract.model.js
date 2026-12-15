// apps/core-business/src/models/installmentContract.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * InstallmentContract — created at sale time when a product is sold under HP.
 * Represents a live hire-purchase agreement with a specific customer.
 */
class InstallmentContract extends Model {}

InstallmentContract.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    contract_code: {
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
    sale_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    customer_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    plan_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: 'Optional reference to the InstallmentPlan template',
    },
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    stock_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    selling_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      comment: 'Full selling price of the product at time of sale',
    },
    down_payment: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    remaining_balance: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      comment: 'selling_price - down_payment (amount to be financed)',
    },
    period_months: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    interest_rate: {
      type: DataTypes.DECIMAL(6, 4),
      allowNull: false,
      defaultValue: 0,
    },
    monthly_payment: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    total_payable: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      comment: 'down_payment + total of all monthly installments',
    },
    paid_installments: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.ENUM('active', 'completed', 'defaulted', 'cancelled'),
      defaultValue: 'active',
    },
    started_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'InstallmentContract',
    tableName: 'installment_contracts',
    underscored: true,
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'uq_installment_contracts_contract_code', unique: true, fields: ['business_id', 'contract_code'] },
      { fields: ['business_id', 'status'] },
      { fields: ['customer_uuid'] },
      { fields: ['sale_uuid'] },
    ],
  },
);

module.exports = InstallmentContract;
