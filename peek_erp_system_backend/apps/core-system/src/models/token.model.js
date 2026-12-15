const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');
const bcrypt = require('bcrypt');

class Token extends Model {
  // Helper method to hash token before saving
  static async hashToken(token) {
    const saltRounds = 10;
    return await bcrypt.hash(token, saltRounds);
  }

  // Helper to verify token
  static async verifyToken(token, hash) {
    return await bcrypt.compare(token, hash);
  }
}

Token.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    token_id: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    token: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    token_type: {
      type: DataTypes.ENUM('access', 'refresh', 'api_key', 'personal_access', 'others'),
      allowNull: false,
      validate: { isIn: [['access', 'refresh', 'api_key', 'personal_access', 'others']] },
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: { type: DataTypes.STRING(100), allowNull: true },
    description: { type: DataTypes.STRING(255), allowNull: true },
    scopes: { type: DataTypes.JSON, allowNull: true },
    expires_at: { type: DataTypes.DATE, allowNull: true },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    last_used_at: { type: DataTypes.DATE, allowNull: true },
    ip_address: { type: DataTypes.STRING(45), allowNull: true },
    user_agent: { type: DataTypes.STRING(255), allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Token',
    tableName: 'tokens',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['user_id'] }, { fields: ['token_id'] }, { fields: ['expires_at'] }],
  },
);

Token.beforeSave(async (token) => {
  if (!token.changed('token')) return;

  const isBcryptHash =
    typeof token.token === 'string' && token.token.startsWith('$2') && token.token.length === 60;

  if (!isBcryptHash) {
    token.token = await Token.hashToken(token.token);
  }
});

Token.beforeValidate(async (token) => {
  if (!token.token_id) {
    const [[{ nextval }]] = await sequelize.query("SELECT nextval('token_id_seq')");
    token.token_id = `TOK-${String(nextval).padStart(8, '0')}`;
  }
});

module.exports = Token;
