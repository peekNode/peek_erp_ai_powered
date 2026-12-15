// apps/core-business/src/models/installmentPlan.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/**
 * InstallmentPlan — template defined at purchase time.
 * Represents the default hire-purchase terms for a product in a business.
 * When billing, these values are used as defaults and can be overridden per contract.
 */
class InstallmentPlan extends Model {}

InstallmentPlan.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    plan_code: {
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
    product_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      comment: 'The product this plan applies to',
    },
    purchase_item_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
      comment: 'Optional — the purchase batch that seeded this plan',
    },
    base_selling_price: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      comment: 'Full selling price of the product (principal + down_payment)',
    },
    down_payment: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    period_months: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 },
    },
    interest_rate: {
      type: DataTypes.DECIMAL(6, 4),
      allowNull: false,
      defaultValue: 0,
      comment: 'Annual interest rate as a percentage (e.g. 12.00 = 12%)',
    },
    monthly_payment: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    total_payable: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      comment: 'down_payment + monthly_payment * period_months',
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'InstallmentPlan',
    tableName: 'installment_plans',
    underscored: true,
    timestamps: true,
    paranoid: false,
    indexes: [
      { fields: ['business_id', 'product_uuid'] },
      { fields: ['plan_code', 'business_id'], unique: true },
    ],
  },
);

module.exports = InstallmentPlan;
