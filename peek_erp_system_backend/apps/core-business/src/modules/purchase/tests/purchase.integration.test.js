const request = require('supertest');
const express = require('express');
const purchaseRoutes = require('../routes/index');
const errorHandler = require('../../../middlewares/error.middleware');

describe('Purchase Orchestration API Integration Tests', () => {
  let app;

  const mockHeaders = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-123',
    'x-business-id': 'biz-123',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Mount specifically matching the typical structural bindings
    app.use('/api/v1/purchases', purchaseRoutes);
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[PUT] /api/v1/purchases/:id/receive - Blocks access unconditionally if gateway secret is missing', async () => {
    const res = await request(app)
      .put('/api/v1/purchases/11111111-1111-1111-1111-111111111111/receive')
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('[POST] /api/v1/purchases - Requires 1+ items validating arrays properly', async () => {
    const res = await request(app).post('/api/v1/purchases').set(mockHeaders).send({
      purchase_no: 'PO-001',
      supplier_uuid: '11111111-1111-1111-1111-111111111111',
      items: [], // Empty Array catches securely mapping Joi correctly
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'items' })]),
    );
  });
});
