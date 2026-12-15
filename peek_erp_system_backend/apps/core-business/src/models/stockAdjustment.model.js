// apps/core-business/src/models/stockAdjustment.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class StockAdjustment extends Model {}

StockAdjustment.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    adjustment_code: {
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
    adjustment_type: {
      type: DataTypes.ENUM(
        'expired_disposal',
        'branch_transfer',
        'supplier_return',
        'damage_write_off',
        'audit_correction',
        'stock_addition',
      ),
      allowNull: true,
    },
    destination_branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    connected_party_type: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    connected_party_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    reason: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    total_loss_amount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: true,
      defaultValue: 0,
      comment: 'Total inventory value written off (expired, damaged, etc.)',
    },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      defaultValue: 'pending',
    },
    remarks: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    approved_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    approved_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'StockAdjustment',
    tableName: 'stock_adjustments',
    indexes: [
      { name: 'uq_stock_adjustments_adjustment_code', unique: true, fields: ['business_id', 'adjustment_code'] },
    ],
    underscored: true,
    timestamps: true,
  },
);

module.exports = StockAdjustment;
