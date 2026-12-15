// apps/core-business/src/models/loyaltyPointsHistory.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class LoyaltyPointsHistory extends Model {}

LoyaltyPointsHistory.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    history_code: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    loyalty_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    customer_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    transaction_type: {
      type: DataTypes.ENUM('earn', 'redeem'),
      allowNull: false,
    },
    points: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 },
    },
    reason: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    processed_by: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    processed_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    modelName: 'LoyaltyPointsHistory',
    tableName: 'loyalty_points_history',
    underscored: true,
    timestamps: false, // Transactional history uses processed_at
  },
);

module.exports = LoyaltyPointsHistory;
