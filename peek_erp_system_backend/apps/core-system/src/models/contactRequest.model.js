const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

/** Somebody asked on the public website for a demo or for the application. */
class ContactRequest extends Model {}

ContactRequest.init(
  {
    uuid: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    request_type: { type: DataTypes.STRING(20), allowNull: false },
    name: { type: DataTypes.STRING(100), allowNull: false },
    business_name: { type: DataTypes.STRING(150), allowNull: false },
    email: { type: DataTypes.STRING(150), allowNull: false },
    phone: { type: DataTypes.STRING(25), allowNull: false },
    business_type: { type: DataTypes.STRING(60), allowNull: true },
    branch_count: { type: DataTypes.INTEGER, allowNull: true },
    message: { type: DataTypes.STRING(1000), allowNull: true },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'new' },
    note: { type: DataTypes.STRING(500), allowNull: true },
    handled_by: { type: DataTypes.UUID, allowNull: true },
    handled_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    modelName: 'ContactRequest',
    tableName: 'contact_requests',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [{ fields: ['status', 'created_at'] }],
  },
);

module.exports = ContactRequest;
