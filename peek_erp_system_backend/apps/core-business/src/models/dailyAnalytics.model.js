// apps/core-business/src/models/dailyAnalytics.model.js
//
// One logical row per calendar day (per business, optionally per branch).
// DB uniqueness: (business_id, branch_id, analytics_date) WHERE deleted_at IS NULL
// (branch_id is NULL for “whole business” aggregates; use the same null vs UUID
// consistently when querying — see analytics.repository ensureRecordExists.)
//
// How rows are written
// ───────────────────
// • Incremental “append” (same row, add to counters): modules/analytics/processors/analytics.processor.js
//   → repositories/analytics.repository.js appendDeltas()
// • Full replace of fields: analytics.repository fullOverwrite()
// • Status only: analytics.repository updateStatus()
// • Event → column mapping (what to change when adding a new metric):
//     – internal.service updateSalesAnalytics → total_sales_amount, total_orders_count,
//       total_items_sold, cash_sales_amount | card_sales_amount | online_sales_amount |
//       credit_sales_amount (from payment_method), new_customers_count
//     – updatePaymentAnalytics → total_expense_amount
//     – updateCustomerAnalytics → total_customers_count
//     – updateCreditAnalytics → total_credit_given, total_credit_collected, outstanding_credit_amount
//   Processor also recomputes average_order_value from totals after each sales delta.
//
// If you add a new column here, wire it in: appendDeltas (numeric add), processor if derived,
// and the relevant method in modules/analytics/services/internal.service.js
//
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class DailyAnalytics extends Model {}

DailyAnalytics.init(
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
    branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    analytics_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    total_sales_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    total_orders_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    // goods sold by weight or volume (1.5 kg) make this a decimal
    total_items_sold: {
      type: DataTypes.DECIMAL(14, 3),
      defaultValue: 0,
    },
    average_order_value: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    cash_sales_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    card_sales_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    online_sales_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    credit_sales_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    total_expense_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    gross_profit_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    net_profit_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    total_customers_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    new_customers_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    total_credit_given: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    total_credit_collected: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    outstanding_credit_amount: {
      type: DataTypes.DECIMAL(18, 2),
      defaultValue: 0.0,
    },
    status: {
      type: DataTypes.ENUM('draft', 'calculated', 'finalized', 'locked'),
      defaultValue: 'calculated',
    },
    calculated_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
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
    modelName: 'DailyAnalytics',
    tableName: 'daily_analytics',
    underscored: true,
    timestamps: true,
    paranoid: true,
    indexes: [
      {
        unique: true,
        fields: ['business_id', 'branch_id', 'analytics_date'],
        where: { deleted_at: null },
      },
    ],
  },
);

module.exports = DailyAnalytics;
