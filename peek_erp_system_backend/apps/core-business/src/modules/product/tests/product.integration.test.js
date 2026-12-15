const request = require('supertest');
const express = require('express');
const productRoutes = require('../routes/product.routes');
const errorHandler = require('../../../middlewares/error.middleware');

// Optional: Mocks the DB Layer for Integration if real test DB is not spun up
// const { Product, Category } = require('../../../models');
// jest.mock('../../../models');

describe('Product API Integration Tests', () => {
  let app;

  const mockHeaders = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-123',
    'x-business-id': 'biz-123',
    'x-branch-id': 'branch-123',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());
    // Mount routes
    app.use('/api/v1/products', productRoutes);
    // Error handler
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[POST] /api/v1/products - Should reject without gateway secret', async () => {
    const res = await request(app).post('/api/v1/products').send({
      product_code: 'P01',
      category_uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Test Product',
      unit: 'kg',
    });

    // Expected to hit Gateway Guard
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('[POST] /api/v1/products - Should fail validation if unit is missing', async () => {
    const res = await request(app).post('/api/v1/products').set(mockHeaders).send({
      product_code: 'P01',
      category_uuid: '11111111-1111-1111-1111-111111111111',
      name: 'Test Product',
      // unit missing
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details[0].field).toBe('unit');
  });

  // Example mocking standard DB response for success
  // it('[POST] /api/v1/products - Should create product successfully when valid', async () => {
  //    ...
  // });
});
