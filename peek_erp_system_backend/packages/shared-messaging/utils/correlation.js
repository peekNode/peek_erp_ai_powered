const { v4: uuidv4 } = require('uuid');

function generateCorrelationId() {
  return uuidv4();
}

function getCorrelationId(context) {
  return context?.correlationId || generateCorrelationId();
}

module.exports = { generateCorrelationId, getCorrelationId };
