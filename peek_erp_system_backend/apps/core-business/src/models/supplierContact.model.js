// apps/core-business/src/models/supplierContact.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class SupplierContact extends Model {}

SupplierContact.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    contact_code: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    supplier_uuid: {
      type: DataTypes.UUID,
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
      type: DataTypes.STRING(100),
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
    designation: {
      type: DataTypes.STRING(50),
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
    modelName: 'SupplierContact',
    tableName: 'supplier_contacts',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = SupplierContact;
