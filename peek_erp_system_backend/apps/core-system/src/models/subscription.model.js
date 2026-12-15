const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class Subscription extends Model {}

Subscription.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    business_id: { type: DataTypes.UUID, allowNull: false },
    subscription_plan_uuid: { type: DataTypes.UUID, allowNull: false },
    status: {
      type: DataTypes.ENUM('trialing', 'active', 'past_due', 'cancelled', 'expired', 'suspended'),
      defaultValue: 'trialing',
      validate: { isIn: [['trialing', 'active', 'past_due', 'cancelled', 'expired', 'suspended']] },
    },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    end_date: { type: DataTypes.DATEONLY, allowNull: true },
    next_billing_date: { type: DataTypes.DATEONLY, allowNull: true },
    cancelled_at: { type: DataTypes.DATE, allowNull: true },
    cancellation_reason: { type: DataTypes.TEXT, allowNull: true },
    auto_renew: { type: DataTypes.BOOLEAN, defaultValue: true },
    trial_ends_at: { type: DataTypes.DATE, allowNull: true },
    grace_period_ends_at: { type: DataTypes.DATE, allowNull: true },
    price_at_subscription: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: { min: 0 },
    },
    currency_code: {
      type: DataTypes.CHAR(3),
      allowNull: false,
      validate: { len: [3, 3], isUppercase: true },
    },
    discount_percentage: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
    tax_percentage: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
    metadata: { type: DataTypes.JSON, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Subscription',
    tableName: 'subscription',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['business_id', 'subscription_plan_uuid', 'status'] }],
  },
);

module.exports = Subscription;
