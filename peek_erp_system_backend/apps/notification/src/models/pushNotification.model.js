const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PushNotification = sequelize.define(
  'PushNotification',
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    notification_id: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    event_id: {
      type: DataTypes.UUID,
      allowNull: false,
      // FK to notification_events(uuid)
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      // FK to users(uuid)
    },
    device_token: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    body: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    data: {
      type: DataTypes.JSON,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('pending', 'sent', 'delivered', 'failed', 'read'),
      allowNull: false,
      defaultValue: 'pending',
    },
    provider_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    attempt_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    last_attempt_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    next_retry_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    delivered_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    read_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'push_notifications',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { name: 'uq_push_notifications_notification_id', unique: true, fields: ['notification_id'] },
      { fields: ['notification_id'] },
      { fields: ['user_id'] },
      { fields: ['status'] },
      { fields: ['device_token'] },
      { fields: ['created_at'] },
      { fields: ['user_id', 'status'] },
      { fields: ['notification_id', 'event_id'] },
    ],
  },
);

module.exports = PushNotification;
