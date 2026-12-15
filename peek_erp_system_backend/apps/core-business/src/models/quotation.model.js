// apps/core-business/src/models/quotation.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/** Quotation — prices offered to a customer. It moves neither stock nor money. */
class Quotation extends Model {}

Quotation.init(
  {
    uuid: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quotation_no: { type: DataTypes.STRING(30), allowNull: false },
    business_id: { type: DataTypes.UUID, allowNull: false },
    branch_id: { type: DataTypes.UUID, allowNull: true },
    customer_uuid: { type: DataTypes.UUID, allowNull: true },
    customer_name: {
      type: DataTypes.STRING(150),
      allowNull: true,
      comment: 'For somebody who is not in the customer list',
    },
    gross_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    total_discount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    total_amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    valid_until: { type: DataTypes.DATEONLY, allowNull: false },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    with_signature: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'Print the authorised signature of the settings',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'open',
      comment: 'open, converted or cancelled',
    },
    sale_uuid: { type: DataTypes.UUID, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Quotation',
    tableName: 'quotations',
    underscored: true,
    timestamps: true,
    paranoid: false,
    indexes: [
      { name: 'uq_quotations_quotation_no', unique: true, fields: ['business_id', 'quotation_no'] },
      { fields: ['business_id', 'created_at'] },
    ],
  },
);

module.exports = Quotation;
