// models/index.js
const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const { sequelize } = require('../config/database'); // ✅ FIXED IMPORT

// ────────────────────────────────────────────────
// 1. Collect all model files
// ────────────────────────────────────────────────
const basename = path.basename(__filename);

const modelFiles = fs.readdirSync(__dirname).filter((file) => {
  return (
    file.indexOf('.') !== 0 &&
    file !== basename &&
    file !== 'associations.js' &&
    file.endsWith('.js')
  );
});

// ────────────────────────────────────────────────
// 2. Import all class-based models
// ────────────────────────────────────────────────
const models = {};

modelFiles.forEach((file) => {
  const model = require(path.join(__dirname, file));

  // Since you're using class-based models,
  // DO NOT call them as functions
  if (model && model.name) {
    models[model.name] = model;
  } else {
    console.warn(`⚠️ Could not register model from file: ${file}`);
  }
});

// ────────────────────────────────────────────────
// 3. Setup Associations (after all models loaded)
// ────────────────────────────────────────────────
const setupAssociations = require('./associations');
if (typeof setupAssociations === 'function') {
  setupAssociations(models);
}

// ────────────────────────────────────────────────
// 4. Export
// ────────────────────────────────────────────────
module.exports = {
  sequelize,
  Sequelize,
  ...models,
  models,
};

// ────────────────────────────────────────────────
// Dev Debug Log
// ────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  console.log(`→ Loaded ${Object.keys(models).length} models:`);
  console.log('  ' + Object.keys(models).join(', '));
}
