// apps/core-business/src/models/loyaltyPoints.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class LoyaltyPoints extends Model {}

LoyaltyPoints.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    customer_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    points_balance: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      validate: { min: 0 },
    },
    redeemed_points: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    modelName: 'LoyaltyPoints',
    tableName: 'loyalty_points',
    underscored: true,
    timestamps: true,
  },
);

module.exports = LoyaltyPoints;
