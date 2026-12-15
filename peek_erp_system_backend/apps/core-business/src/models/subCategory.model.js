// apps/core-business/src/models/subCategory.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class SubCategory extends Model {}

SubCategory.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    sub_category_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    category_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    updated_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    deleted_by: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'SubCategory',
    tableName: 'sub_categories',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = SubCategory;
