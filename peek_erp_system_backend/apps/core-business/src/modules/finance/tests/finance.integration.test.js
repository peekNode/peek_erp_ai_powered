const request = require('supertest');
const express = require('express');
const transactionRoutes = require('../routes/transaction.routes');
const errorHandler = require('../../../middlewares/error.middleware');

describe('Finance API Integration Tests', () => {
  let app;

  const mockHeaders = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-123',
    'x-business-id': 'biz-123',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/finance/transactions', transactionRoutes);
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[POST] /api/v1/finance/transactions/bank - Rejects if missing gateway token', async () => {
    const res = await request(app).post('/api/v1/finance/transactions/bank').send({
      bank_uuid: '11111111-1111-1111-1111-111111111111',
      transaction_type: 'credit',
      amount: 1500.0,
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('[POST] /api/v1/finance/transactions/cash - Rejects negative amount formatting', async () => {
    const res = await request(app).post('/api/v1/finance/transactions/cash').set(mockHeaders).send({
      transaction_type: 'out',
      amount: -50.0,
      reason: 'negative slip test',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details[0].field).toBe('amount');
  });
});
