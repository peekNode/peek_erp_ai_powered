const { sequelize } = require('../config/database');
const models = require('./associations');

module.exports = {
  sequelize,
  ...models,
};
