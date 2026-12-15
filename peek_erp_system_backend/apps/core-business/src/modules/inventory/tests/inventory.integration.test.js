const request = require('supertest');
const express = require('express');
const stockMovementRoutes = require('../routes/stockMovement.routes');
const errorHandler = require('../../../middlewares/error.middleware');

describe('Inventory API Integration Tests', () => {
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
    app.use('/api/v1/inventory/movements', stockMovementRoutes);
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[POST] /api/v1/inventory/movements - Should reject without gateway secret', async () => {
    const res = await request(app).post('/api/v1/inventory/movements').send({
      movement_code: 'MOV-1',
      branch_id: '11111111-1111-1111-1111-111111111111',
      product_uuid: '22222222-2222-2222-2222-222222222222',
      movement_type: 'purchase',
      quantity: 10,
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('[POST] /api/v1/inventory/movements - Should fail validation for negative quantity', async () => {
    const res = await request(app).post('/api/v1/inventory/movements').set(mockHeaders).send({
      movement_code: 'MOV-1',
      branch_id: '11111111-1111-1111-1111-111111111111',
      product_uuid: '22222222-2222-2222-2222-222222222222',
      movement_type: 'sale',
      quantity: -5,
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details[0].field).toBe('quantity');
  });

  it('[POST] /api/v1/inventory/movements - Should fail if transfer lacks destination_branch_id', async () => {
    const res = await request(app).post('/api/v1/inventory/movements').set(mockHeaders).send({
      movement_code: 'MOV-TRANS',
      branch_id: '11111111-1111-1111-1111-111111111111',
      product_uuid: '22222222-2222-2222-2222-222222222222',
      movement_type: 'transfer',
      quantity: 10,
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
