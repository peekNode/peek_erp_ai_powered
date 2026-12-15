// apps/core-business/src/models/quotationItem.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/** A line of a quotation. Names and prices are copied, so the offer never changes afterwards. */
class QuotationItem extends Model {}

QuotationItem.init(
  {
    uuid: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quotation_uuid: { type: DataTypes.UUID, allowNull: false },
    line_number: { type: DataTypes.INTEGER, allowNull: false },
    stock_uuid: { type: DataTypes.UUID, allowNull: true, comment: 'Empty for a non-stock item' },
    product_uuid: { type: DataTypes.UUID, allowNull: true },
    name: { type: DataTypes.STRING(255), allowNull: false },
    sku: { type: DataTypes.STRING(100), allowNull: true },
    unit: { type: DataTypes.STRING(50), allowNull: true },
    quantity: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    selling_price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    discount_per_unit: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    cost_per_unit: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
  },
  {
    sequelize,
    modelName: 'QuotationItem',
    tableName: 'quotation_items',
    underscored: true,
    timestamps: false,
    indexes: [{ fields: ['quotation_uuid'] }],
  },
);

module.exports = QuotationItem;
