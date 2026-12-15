// apps/core-system/src/globals/logger.js
require('module-alias/register');

const logger = require('@peek/shared-logger');

global.logger = logger;

module.exports = logger;
