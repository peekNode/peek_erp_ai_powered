const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class NotificationTemplate extends Model {}

NotificationTemplate.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM('email', 'sms', 'push'),
      allowNull: false,
    },
    subject_template: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: 'Used primarily for email or push title',
    },
    body_template: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'NotificationTemplate',
    tableName: 'notification_templates',
    indexes: [
      { name: 'uq_notification_templates_name', unique: true, fields: ['name'] },
    ],
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  },
);

module.exports = NotificationTemplate;
