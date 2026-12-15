// apps/core-business/src/models/product.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class Product extends Model {}

Product.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    product_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    category_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    sub_category_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    brand_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    sku: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    barcode: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    slug: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    unit: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_expiry_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    is_warranty_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    is_installment_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      comment:
        'Whether this product can be sold or purchased under a hire-purchase/installment plan',
    },
    expiry_alert_days: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    low_stock_threshold: {
      type: DataTypes.INTEGER,
      defaultValue: 10,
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
    modelName: 'Product',
    tableName: 'products',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = Product;
