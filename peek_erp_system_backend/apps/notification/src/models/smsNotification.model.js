const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { encrypt, decrypt } = require('../utils/encryption.util');

const SmsNotification = sequelize.define(
  'SmsNotification',
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    notification_id: {
      type: DataTypes.STRING(50),
      allowNull: false,
      // Logical notification reference ID. Indexed.
    },
    event_id: {
      type: DataTypes.UUID,
      allowNull: false,
      // Related notification event. FK to notification_events(uuid).
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      // Target user reference. FK to users(uuid). Indexed.
    },
    phone_number: {
      type: DataTypes.STRING(255), // Increased size due to encryption
      allowNull: false,
      get() {
        const rawValue = this.getDataValue('phone_number');
        return rawValue ? decrypt(rawValue) : null;
      },
      set(value) {
        if (value) {
          // Optional: Keep regex validation if we trust value before encrypting, but Sequelize validation might run on the raw encrypted string if we don't disable it or implement custom validator on the logic layer. We will remove the regex here and assume validation on route/controller layer.
          this.setDataValue('phone_number', encrypt(value));
        }
      },
    },
    body: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'sent', 'delivered', 'failed'),
      allowNull: false,
      defaultValue: 'pending',
    },
    provider_message_id: {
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
    error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    segments: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
    },
    cost: {
      type: DataTypes.DECIMAL(10, 4),
      allowNull: true,
    },
  },
  {
    tableName: 'sms_notifications',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { name: 'uq_sms_notifications_notification_id', unique: true, fields: ['notification_id'] },
      { fields: ['phone_number'] }, // Note: indexing encrypted fields might not be useful for partial search, only exact match
      { fields: ['status'] },
      { fields: ['notification_id'] },
      { fields: ['created_at'] },
      { fields: ['user_id', 'status'] },
      { fields: ['notification_id', 'event_id'] },
    ],
  },
);

module.exports = SmsNotification;
