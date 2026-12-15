const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

class UserSecurity extends Model {
  // Hash password
  static async hashPassword(password) {
    const saltRounds = 12; // configurable
    return await bcrypt.hash(password, saltRounds);
  }

  // Verify password
  static async verifyPassword(password, hash) {
    return await bcrypt.compare(password, hash);
  }

  // Encrypt 2FA secret
  static encryptSecret(secret, key) {
    const cipher = crypto.createCipheriv('aes-256-gcm', key, key.slice(0, 16));
    let encrypted = cipher.update(secret, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return encrypted;
  }

  // Decrypt 2FA secret
  static decryptSecret(encrypted, key) {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, key.slice(0, 16));
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }
}

UserSecurity.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    password_hash: { type: DataTypes.STRING(255), allowNull: false, validate: { notEmpty: true } },
    pin_hash: { type: DataTypes.STRING(255), allowNull: true },
    password_changed_at: { type: DataTypes.DATE, allowNull: true },
    two_factor_enabled: { type: DataTypes.BOOLEAN, defaultValue: false },
    two_factor_secret: { type: DataTypes.TEXT, allowNull: true, validate: { len: [0, 255] } },
    two_factor_recovery_codes: {
      type: DataTypes.JSON,
      allowNull: true,
      validate: { isArray: true },
    },
    last_failed_login_attempt: { type: DataTypes.DATE, allowNull: true },
    failed_login_count: { type: DataTypes.INTEGER, defaultValue: 0 },
    lockout_until: { type: DataTypes.DATE, allowNull: true },
    last_login_at: { type: DataTypes.DATE, allowNull: true },
    last_logout_at: { type: DataTypes.DATE, allowNull: true },
    last_password_changed_at: { type: DataTypes.DATE, allowNull: true },
    password_change_required: { type: DataTypes.BOOLEAN, defaultValue: false },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'UserSecurity',
    tableName: 'user_security',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [
      { fields: ['user_uuid'] },
      { fields: ['failed_login_count'] },
      { fields: ['lockout_until'] },
    ],
  },
);

// Removed hooks to prevent double-hashing, as services already use PasswordService.

module.exports = UserSecurity;
