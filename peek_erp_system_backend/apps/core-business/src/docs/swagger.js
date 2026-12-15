const swaggerJsdoc = require('swagger-jsdoc');
const path = require('path');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Peek ERP Core Business Service API',
      version: '1.0.0',
      description:
        'API documentation for the Core Business service (Product, Sales, Inventory modules).',
    },
    servers: [
      {
        url: 'http://localhost:7002/api/v1',
        description: 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-gateway-secret',
          description: 'Secret required for direct access via Gateway',
        },
        UserAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-user-uuid',
          description: 'Forwarded User UUID',
        },
        BusinessAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-business-id',
          description: 'Forwarded Business ID for tenant isolation',
        },
      },
    },
    security: [
      {
        ApiKeyAuth: [],
        UserAuth: [],
        BusinessAuth: [],
      },
    ],
  },
  apis: [
    path.join(__dirname, '*.yaml'),
    // include inline comments from routes if needed later: path.join(__dirname, '../modules/**/*.routes.js')
  ],
};

const specs = swaggerJsdoc(options);
module.exports = specs;
