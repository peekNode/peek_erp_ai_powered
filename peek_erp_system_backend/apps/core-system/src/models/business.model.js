const { DataTypes, Model } = require('sequelize');
const { sequelize } = require('../config/database');
class Business extends Model {}

Business.init(
  {
    uuid: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    business_code: {
      type: DataTypes.STRING(30),
      allowNull: false,
      unique: true,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    legal_name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    registration_number: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    tax_id: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    industry_type: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    default_currency: {
      type: DataTypes.STRING(10),
      allowNull: false,
    },
    financial_year_start: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    logo_url: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    website: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    phone: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    email: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    address_line_1: { type: DataTypes.STRING(200), allowNull: false },
    address_line_2: { type: DataTypes.STRING(200), allowNull: true },
    city: { type: DataTypes.STRING(100), allowNull: false },
    state: { type: DataTypes.STRING(100), allowNull: true },
    country: { type: DataTypes.STRING(100), allowNull: false },
    postal_code: { type: DataTypes.STRING(20), allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    deleted_by: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: 'Business',
    tableName: 'business',
    timestamps: true,
    paranoid: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    deletedAt: 'deleted_at',
    indexes: [{ fields: ['business_code'] }, { fields: ['tax_id'] }],
  },
);

Business.beforeValidate(async (business) => {
  if (!business.business_code) {
    const [[{ nextval }]] = await sequelize.query("SELECT nextval('business_code_seq')");
    business.business_code = `BUS-${String(nextval).padStart(8, '0')}`;
  }
});

module.exports = Business;
