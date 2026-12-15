const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');

class Setting extends Model {}

Setting.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },

    category_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },

    key: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },

    label: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },

    data_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },

    default_value: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    validation_rules: {
      type: DataTypes.JSON,
      allowNull: true,
    },

    is_user_level: { type: DataTypes.BOOLEAN, defaultValue: false },
    is_business_level: { type: DataTypes.BOOLEAN, defaultValue: false },
    is_branch_level: { type: DataTypes.BOOLEAN, defaultValue: false },
    is_secret: { type: DataTypes.BOOLEAN, defaultValue: false },
    is_system: { type: DataTypes.BOOLEAN, defaultValue: false },

    created_by: {
      type: DataTypes.UUID,
      allowNull: false,
    },

    updated_by: {
      // ✅ FIXED (you had wrong datatype before)
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'Setting',
    tableName: 'settings',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',

    indexes: [
      {
        unique: true,
        fields: ['category_uuid', 'key'], // ✅ FIXED HERE
      },
    ],
  },
);

module.exports = Setting;
