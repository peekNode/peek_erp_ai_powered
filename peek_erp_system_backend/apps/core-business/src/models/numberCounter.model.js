// apps/core-business/src/models/numberCounter.model.js
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

/** Last number given out per business and kind of record (SAL, PO, MVT…). */
class NumberCounter extends Model {}

NumberCounter.init(
  {
    business_id: { type: DataTypes.UUID, primaryKey: true },
    prefix: { type: DataTypes.STRING(10), primaryKey: true },
    last_number: { type: DataTypes.BIGINT, allowNull: false },
  },
  {
    sequelize,
    modelName: 'NumberCounter',
    tableName: 'number_counters',
    underscored: true,
    timestamps: false,
  },
);

module.exports = NumberCounter;
