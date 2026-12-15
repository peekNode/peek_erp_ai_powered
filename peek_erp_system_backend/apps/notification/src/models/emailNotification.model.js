const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { encrypt, decrypt } = require('../utils/encryption.util');

const EmailNotification = sequelize.define(
  'EmailNotification',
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
      // FK to notification_events(uuid)
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      // FK to users(uuid)
    },
    to_email: {
      type: DataTypes.STRING(255), // String length handles the encrypted string
      allowNull: false,
      get() {
        const rawValue = this.getDataValue('to_email');
        return rawValue ? decrypt(rawValue) : null;
      },
      set(value) {
        if (value) {
          this.setDataValue('to_email', encrypt(value));
        }
      },
    },
    from_email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        isEmail: true,
      },
    },
    subject: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    html_body_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
      // Template file name or identifier. Used for rendering HTML template.
    },
    text_body: {
      type: DataTypes.TEXT,
      allowNull: false,
      // Plain text version of email. Required for fallback & compliance.
    },
    status: {
      type: DataTypes.ENUM(
        'pending',
        'sent',
        'delivered',
        'opened',
        'clicked',
        'bounced',
        'failed',
      ),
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
    delivered_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    opened_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    clicked_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    bounce_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    error: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'email_notifications',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { name: 'uq_email_notifications_notification_id', unique: true, fields: ['notification_id'] },
      { fields: ['notification_id'] },
      { fields: ['user_id'] },
      { fields: ['status'] },
      { fields: ['to_email'] },
      { fields: ['created_at'] },
      { fields: ['user_id', 'status'] },
      { fields: ['notification_id', 'event_id'] },
    ],
  },
);

module.exports = EmailNotification;
