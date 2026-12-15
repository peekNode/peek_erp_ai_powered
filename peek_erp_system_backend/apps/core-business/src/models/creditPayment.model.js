// apps/core-business/src/models/creditPayment.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class CreditPayment extends Model {}

CreditPayment.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    payment_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    credit_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    paid_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    received_by: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    paid_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
    deleted_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'CreditPayment',
    tableName: 'credit_payments',
    underscored: true,
    timestamps: false, // Using fixed paid_at and custom deletion
    paranoid: true,
    deletedAt: 'deleted_at',
  },
);

module.exports = CreditPayment;
