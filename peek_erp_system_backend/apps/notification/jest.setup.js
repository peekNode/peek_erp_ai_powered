// apps/core-system/jest.setup.js
process.env.PORT = '3001';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.GATEWAY_SECRET = 'peek-erp-test-secret-2025';
process.env.JWT_SECRET = 'test-access-secret';
