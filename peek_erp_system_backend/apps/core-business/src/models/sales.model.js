// apps/core-business/src/models/sales.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class Sales extends Model {}

Sales.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sales_no: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    customer_uuid: {
      type: DataTypes.UUID,
      allowNull: true, // Nullable for walk-in sales
    },
    total_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    total_discount: {
      type: DataTypes.DECIMAL(15, 2),
      defaultValue: 0.0,
    },
    gross_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
    },
    // on a credit bill: what the customer paid at the counter (the rest is the credit)
    paid_now: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
    },
    payment_method: {
      type: DataTypes.ENUM('cash', 'bank', 'credit', 'cheque'),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('draft', 'completed', 'cancelled', 'returned', 'partially_returned'),
      defaultValue: 'completed',
    },
    sold_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    // ── Checkout ────────────────────────────────────────────────────────────────
    // Once a sale is completed it enters the checkout queue.  A cashier/supervisor
    // marks it as checked_out, recording who did it and when.
    checkout_status: {
      type: DataTypes.ENUM('pending', 'checked_out'),
      defaultValue: 'pending',
      allowNull: false,
    },
    checkout_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    checkout_at: {
      type: DataTypes.DATE,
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
    modelName: 'Sales',
    tableName: 'sales',
    indexes: [
      { name: 'uq_sales_sales_no', unique: true, fields: ['business_id', 'sales_no'] },
    ],
    underscored: true,
    timestamps: true, // Need created_at/updated_at/sold_at
    paranoid: true,
  },
);

module.exports = Sales;
