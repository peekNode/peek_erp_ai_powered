module.exports = {
  jwt: {
    secret: process.env.JWT_SECRET || 'super-secret-key',
    issuer: process.env.JWT_ISSUER || null,
    audience: process.env.JWT_AUDIENCE || null,
  },

  headers: {
    correlationId: 'x-correlation-id',
    userContext: 'x-user-context',
  },

  roles: {
    ADMIN: 'admin',
    MANAGER: 'manager',
    STAFF: 'staff',
    USER: 'user',
  },

  rateLimit: {
    windowMs: 15 * 60 * 1000,
    max: 100,
  },

  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  },
};
