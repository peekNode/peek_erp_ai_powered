const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class SubscriptionPlan extends Model {}

SubscriptionPlan.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    plan_type: {
      type: DataTypes.ENUM('free', 'trial', 'paid', 'enterprise'),
      allowNull: false,
      validate: { isIn: [['free', 'trial', 'paid', 'enterprise']] },
    },
    billing_cycle: {
      type: DataTypes.ENUM('monthly', 'yearly', 'custom'),
      allowNull: false,
      validate: { isIn: [['monthly', 'yearly', 'custom']] },
    },
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: true, validate: { min: 0 } },
    trial_days: { type: DataTypes.INTEGER, defaultValue: 0 },
    grace_period_days: { type: DataTypes.INTEGER, defaultValue: 0 },
    max_users: { type: DataTypes.INTEGER, allowNull: true },
    max_branches: { type: DataTypes.INTEGER, allowNull: true },
    max_storage_mb: { type: DataTypes.BIGINT, allowNull: true },
    feature_config: { type: DataTypes.JSON, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    is_public: { type: DataTypes.BOOLEAN, defaultValue: true },
    version: { type: DataTypes.INTEGER, defaultValue: 1 },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'SubscriptionPlan',
    tableName: 'subscription_plan',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['is_active', 'plan_type'] }],
  },
);

module.exports = SubscriptionPlan;
