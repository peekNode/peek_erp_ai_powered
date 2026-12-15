// apps/core-business/src/models/index.js
const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const { sequelize } = require('../config/database');

const basename = path.basename(__filename);
const models = {};

// 1. Collect all model files
const modelFiles = fs.readdirSync(__dirname).filter((file) => {
  return (
    file.indexOf('.') !== 0 &&
    file !== basename &&
    file !== 'associations.js' &&
    file.endsWith('.model.js')
  );
});

// 2. Import all class-based models
modelFiles.forEach((file) => {
  const model = require(path.join(__dirname, file));
  if (model && model.name) {
    models[model.name] = model;
  }
});

// 3. Setup Associations
const setupAssociations = require('./associations');
if (typeof setupAssociations === 'function') {
  setupAssociations(models);
}

module.exports = {
  sequelize,
  Sequelize,
  ...models,
  models,
};
