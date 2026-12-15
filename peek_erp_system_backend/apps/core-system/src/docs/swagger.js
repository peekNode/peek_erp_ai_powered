// apps/core-system/src/docs/swagger.js
const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Peek ERP — Core System API',
      version: '1.0.0',
      description: `
## Peek ERP System API

This is the reference documentation for the Peek ERP Core System service,
proxied through the API Gateway at \`http://localhost:8000/api/v1\`.

### Authentication
Most endpoints require a JWT Bearer token.
Obtain a token via **POST /auth/login**, then include it as:

\`\`\`
Authorization: Bearer <access_token>
\`\`\`

### Token Refresh
Use **POST /auth/refresh** with your \`refresh_token\` to get a new access token.
Refresh tokens are rotated on each use.

### RBAC
All protected routes enforce Role-Based Access Control.
Roles and permissions are hierarchically enforced.
      `,
      contact: {
        name: 'PeekNode Engineering',
        email: 'engineering@peeknode.io',
      },
    },
    servers: [
      {
        url: 'http://localhost:8000/api/v1',
        description: 'API Gateway (use this in production)',
      },
      {
        url: 'http://localhost:7001/cs/api/v1',
        description: 'Core System direct (internal only)',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT access token from POST /auth/login',
        },
      },
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object' },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' },
            error_code: { type: 'string' },
          },
        },
        TokenPair: {
          type: 'object',
          properties: {
            access_token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
            refresh_token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
            token_type: { type: 'string', example: 'Bearer' },
            expires_in: { type: 'integer', example: 900 },
          },
        },
        PaginationMeta: {
          type: 'object',
          properties: {
            total: { type: 'integer', example: 42 },
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 20 },
            pages: { type: 'integer', example: 3 },
          },
        },
      },
      responses: {
        Unauthorized: {
          description: 'Authentication required or credentials invalid',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
              example: {
                success: false,
                error_code: 'UNAUTHORIZED',
                message: 'Invalid credentials',
              },
            },
          },
        },
        Forbidden: {
          description: 'Insufficient permissions for this action',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
              example: {
                success: false,
                error_code: 'FORBIDDEN',
                message: 'Insufficient permissions',
              },
            },
          },
        },
        ValidationError: {
          description: 'Request body or parameters failed validation',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
              example: {
                success: false,
                error_code: 'VALIDATION_ERROR',
                message: 'email is required',
              },
            },
          },
        },
        NotFound: {
          description: 'Resource not found',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
              example: { success: false, error_code: 'NOT_FOUND', message: 'User not found' },
            },
          },
        },
        RateLimitError: {
          description: 'Too many requests — rate limit exceeded',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ErrorResponse' },
              example: {
                success: false,
                error_code: 'RATE_LIMIT_EXCEEDED',
                message: 'Too many requests. Try again later.',
              },
            },
          },
        },
      },
    },
    // Default security applied globally — individual public routes override with security: []
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Authentication', description: 'Login, logout, token refresh' },
      { name: 'Password Management', description: 'Change, forgot, reset password' },
      { name: 'PIN Management', description: 'Set, change, verify PIN' },
      { name: 'Two-Factor Authentication', description: 'TOTP-based 2FA setup and verification' },
      { name: 'Users', description: 'User CRUD and profile management' },
      { name: 'Roles', description: 'Role management (RBAC)' },
      { name: 'Permissions', description: 'Permission management (RBAC)' },
      { name: 'User Roles', description: 'Role assignment and revocation (RBAC)' },
      { name: 'Settings', description: 'Settings management (Categories, Definitions, Overrides)' },
      {
        name: 'Subscription Plans',
        description: 'Billing plan definitions (free, trial, paid, enterprise)',
      },
      {
        name: 'Subscriptions',
        description: 'Business subscription lifecycle (create, upgrade, cancel, resume)',
      },
      { name: 'Payments', description: 'Payment processing, history, and refunds' },
      { name: 'Cards', description: 'Payment card management (provider tokens only)' },
      {
        name: 'API Tokens',
        description:
          'API Keys, Personal Access Tokens, and System Integration Tokens. NOT for JWT/session auth.',
      },
    ],
  },
  apis: ['./src/modules/**/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
