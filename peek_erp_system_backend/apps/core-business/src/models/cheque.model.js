// apps/core-business/src/models/cheque.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class Cheque extends Model {}

Cheque.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    cheque_no: {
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
    issued_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    due_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    status: {
      type: DataTypes.ENUM('issued', 'cleared', 'bounced', 'cancelled'),
      defaultValue: 'issued',
    },
    transaction_type: {
      type: DataTypes.STRING(30),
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
    modelName: 'Cheque',
    tableName: 'cheques',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = Cheque;
