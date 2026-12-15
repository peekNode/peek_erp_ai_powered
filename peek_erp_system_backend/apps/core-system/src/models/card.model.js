const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class Card extends Model {}

Card.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    business_id: { type: DataTypes.UUID, allowNull: false },
    card_holder_name: { type: DataTypes.STRING(100), allowNull: false },
    last_four_digits: { type: DataTypes.CHAR(4), allowNull: false },
    brand: {
      type: DataTypes.ENUM('visa', 'mastercard', 'amex', 'other'),
      allowNull: false,
      validate: {
        isIn: [['visa', 'mastercard', 'amex', 'other']],
      },
    },
    expiry_month: { type: DataTypes.INTEGER, allowNull: false },
    expiry_year: { type: DataTypes.INTEGER, allowNull: false },
    provider_token: { type: DataTypes.STRING(255), allowNull: false },
    payment_provider: {
      type: DataTypes.ENUM('stripe', 'paypal', 'internal', 'other'),
      allowNull: false,
      validate: {
        isIn: [['stripe', 'paypal', 'internal', 'other']],
      },
    },
    is_default: { type: DataTypes.BOOLEAN, defaultValue: false },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    billing_address_line1: { type: DataTypes.STRING(255), allowNull: true },
    billing_address_line2: { type: DataTypes.STRING(255), allowNull: true },
    billing_city: { type: DataTypes.STRING(100), allowNull: true },
    billing_state: { type: DataTypes.STRING(100), allowNull: true },
    billing_postal_code: { type: DataTypes.STRING(20), allowNull: true },
    billing_country: { type: DataTypes.CHAR(2), allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Card',
    tableName: 'card',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['business_id', 'is_active'] },
      { unique: true, fields: ['business_id', 'provider_token'] },
    ],
  },
);

module.exports = Card;
