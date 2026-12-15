// apps/core-business/src/models/supplier.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class Supplier extends Model {}

Supplier.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    supplier_code: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'active',
      validate: {
        isIn: [['active', 'inactive']],
      },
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
    modelName: 'Supplier',
    tableName: 'suppliers',
    indexes: [
      { name: 'uq_suppliers_supplier_code', unique: true, fields: ['business_id', 'supplier_code'] },
    ],
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = Supplier;
