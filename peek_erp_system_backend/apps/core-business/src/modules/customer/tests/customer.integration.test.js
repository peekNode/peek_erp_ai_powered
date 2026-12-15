const request = require('supertest');
const express = require('express');
const customerRoutes = require('../routes/customer.routes');
const loyaltyRoutes = require('../routes/loyalty.routes');
const errorHandler = require('../../../middlewares/error.middleware');

describe('Customer & Loyalty API Integration Tests', () => {
  let app;

  const mockHeaders = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-123',
    'x-business-id': 'biz-123',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/customers', customerRoutes);
    // Loyalty mapped under customers domain typically in router index, testing independently here
    app.use('/api/v1/customers/loyalty', loyaltyRoutes);
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[POST] /api/v1/customers/loyalty/:id/earn - Rejects invalid points inputs gracefully', async () => {
    const res = await request(app)
      .post('/api/v1/customers/loyalty/11111111-1111-1111-1111-111111111111/earn')
      .set(mockHeaders)
      .send({
        points: -5,
        reason: 'test error validation',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details[0].field).toBe('points');
  });

  it('[POST] /api/v1/customers - Ensures gateway authentication', async () => {
    const res = await request(app).post('/api/v1/customers').send({
      customer_code: 'CUST-001',
      name: 'Test Customer',
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });
});
