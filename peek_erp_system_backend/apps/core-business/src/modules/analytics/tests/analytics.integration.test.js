const request = require('supertest');
const express = require('express');
const errorHandler = require('../../../middlewares/error.middleware');

// ── Mock service layer to prevent real DB connections ─────────────────────────
jest.mock('../services/analytics.service', () => ({
  listAnalytics: jest.fn(),
  fullRecalculate: jest.fn(),
  setStatusFinalized: jest.fn(),
  setStatusLocked: jest.fn(),
}));
jest.mock('../services/analytics.advanced.service', () => ({
  getSalesAnalysis: jest.fn(),
  getInventoryAnalysis: jest.fn(),
  getCustomerAnalysis: jest.fn(),
  getProfitAnalysis: jest.fn(),
  getSupplierAnalysis: jest.fn(),
  getBasketAnalysis: jest.fn(),
  getTransactionAnalysis: jest.fn(),
  getDiscountAnalysis: jest.fn(),
  getDemandForecast: jest.fn(),
  getTimeAnalysis: jest.fn(),
  getPricingAnalysis: jest.fn(),
  getTopProducts: jest.fn(),
}));
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const analyticsRoutes = require('../routes/index');

describe('Daily Analytics API Integration Tests', () => {
  let app;

  const mockHeaders = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-123',
    'x-business-id': 'biz-123',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Abstracting natively
    app.use('/api/v1/analytics', analyticsRoutes);
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[POST] /api/v1/analytics/recalculate - Blocks access unconditionally if gateway secret is missing', async () => {
    const res = await request(app).post('/api/v1/analytics/recalculate').send({
      analytics_date: '2025-01-01', // valid payload logically but lacking headers securely
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('[POST] /api/v1/analytics/recalculate - Catches Joi validation throwing 400 upon malformed payloads natively', async () => {
    const res = await request(app).post('/api/v1/analytics/recalculate').set(mockHeaders).send({
      analytics_date: 'invalid-date-hash',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'analytics_date' })]),
    );
  });
});
