const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class Payment extends Model {}

Payment.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    business_id: { type: DataTypes.UUID, allowNull: false },
    subscription_uuid: { type: DataTypes.UUID, allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    payment_method: {
      type: DataTypes.ENUM('card', 'bank_transfer', 'wallet', 'manual'),
      allowNull: false,
      validate: { isIn: [['card', 'bank_transfer', 'wallet', 'manual']] },
    },
    payment_provider: { type: DataTypes.STRING, allowNull: false },
    provider_transaction_id: { type: DataTypes.STRING(100), allowNull: true },
    payment_status: {
      type: DataTypes.ENUM('pending', 'succeeded', 'failed', 'refunded', 'cancelled', 'others'),
      allowNull: false,
      validate: { isIn: [['pending', 'succeeded', 'failed', 'refunded', 'cancelled', 'others']] },
    },
    payment_date: { type: DataTypes.DATE, allowNull: false },
    failure_reason: { type: DataTypes.TEXT, allowNull: true },
    refund_amount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    refunded_at: { type: DataTypes.DATE, allowNull: true },
    invoice_number: { type: DataTypes.STRING(50), allowNull: true },
    metadata: { type: DataTypes.JSON, allowNull: true },
    bank_reference: { type: DataTypes.STRING(120), allowNull: true },
    payer_name: { type: DataTypes.STRING(150), allowNull: true },
    receipt_url: { type: DataTypes.STRING(600), allowNull: true },
    review_status: {
      type: DataTypes.ENUM('not_required', 'pending_review', 'approved', 'rejected'),
      allowNull: false,
      defaultValue: 'not_required',
      validate: { isIn: [['not_required', 'pending_review', 'approved', 'rejected']] },
    },
    reviewed_by: { type: DataTypes.UUID, allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    review_note: { type: DataTypes.TEXT, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Payment',
    tableName: 'payment',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['subscription_uuid', 'payment_status', 'payment_date'] },
      { fields: ['business_id', 'payment_method', 'review_status'] },
      { fields: ['review_status', 'payment_date'] },
    ],
  },
);

module.exports = Payment;
