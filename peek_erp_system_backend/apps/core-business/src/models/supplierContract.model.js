// apps/core-business/src/models/supplierContract.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

class SupplierContract extends Model {}

SupplierContract.init(
  {
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    contract_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
    },
    supplier_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    contact_person_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    business_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    branch_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    version: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
    },
    status: {
      type: DataTypes.ENUM('active', 'expired', 'cancelled'),
      defaultValue: 'active',
    },
    cancel_reason: {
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
    modelName: 'SupplierContract',
    tableName: 'supplier_contracts',
    underscored: true,
    timestamps: true,
    paranoid: true,
  },
);

module.exports = SupplierContract;
