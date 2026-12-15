const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NotificationEvent = sequelize.define(
  'NotificationEvent',
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    notification_id: {
      type: DataTypes.STRING(50),
      allowNull: false,
      // Indexed. Used across channels.
    },
    event_type: {
      type: DataTypes.STRING(100),
      allowNull: false,
      // e.g., order_created, payment_received. Indexed.
    },
    template_id: {
      type: DataTypes.UUID,
      allowNull: true,
      // FK to notification_templates(uuid)
    },
    actor_id: {
      type: DataTypes.UUID,
      allowNull: true,
      // FK to users(uuid). Nullable for system events.
    },
    actor_type: {
      type: DataTypes.ENUM('user', 'system', 'admin', 'service'),
      allowNull: false,
    },
    context: {
      type: DataTypes.JSON,
      allowNull: false,
      // Event metadata payload. Required for dynamic template rendering.
    },
    processed_at: {
      type: DataTypes.DATE,
      allowNull: true,
      // When event was processed for dispatch. Indexed.
    },
  },
  {
    tableName: 'notification_events',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: false,
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['notification_id'] },
      { fields: ['event_type'] },
      { fields: ['processed_at'] },
    ],
  },
);

module.exports = NotificationEvent;
