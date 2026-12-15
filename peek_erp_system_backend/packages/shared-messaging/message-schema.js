const Ajv = require('ajv');
const ajv = new Ajv({ allErrors: true });

const messageSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    type: { type: 'string' },
    version: { type: 'string' },
    source: { type: 'string' },
    timestamp: { type: 'string', format: 'date-time' },
    correlationId: { type: 'string' },
    data: { type: 'object' },
  },
  required: ['id', 'type', 'timestamp', 'correlationId', 'data'],
  additionalProperties: false,
};

function validateMessage(msg) {
  const validate = ajv.compile(messageSchema);
  const valid = validate(msg);
  return { valid, errors: validate.errors };
}

module.exports = { messageSchema, validateMessage };
