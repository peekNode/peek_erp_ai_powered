const request = require('supertest');
const express = require('express');
const errorHandler = require('../../../middlewares/error.middleware');

// ── Mock service layer to prevent real DB connections ─────────────────────────
jest.mock('../services/supplier.service', () => ({
  create: jest.fn(),
  list: jest.fn(),
  get: jest.fn(),
  update: jest.fn(),
  setStatus: jest.fn(),
}));
jest.mock('../services/contract.service', () => ({
  init: jest.fn(),
  upgrade: jest.fn(),
  cancel: jest.fn(),
  list: jest.fn(),
  get: jest.fn(),
}));
jest.mock('../services/contact.service', () => ({
  create: jest.fn(),
  list: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
}));
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const supplierRoutes = require('../routes/supplier.routes');
const contactRoutes = require('../routes/contact.routes');
const contractRoutes = require('../routes/contract.routes');

describe('Supplier & Contract API Integration Tests', () => {
  let app;

  const mockHeaders = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-123',
    'x-business-id': 'biz-123',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());

    const router = express.Router();
    router.use('/suppliers', supplierRoutes);
    router.use('/suppliers/:supplier_uuid/contacts', contactRoutes);
    router.use('/suppliers/:supplier_uuid/contracts', contractRoutes);

    app.use('/api/v1', router);
    app.use(errorHandler);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('[POST] /api/v1/suppliers - Enforces gateway restrictions globally', async () => {
    const res = await request(app).post('/api/v1/suppliers').send({
      supplier_code: 'SUP-001',
      name: 'Global Supply Co',
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('[POST] /api/v1/suppliers/:supplier_uuid/contracts - Rejects misaligned dates logically', async () => {
    const res = await request(app)
      .post('/api/v1/suppliers/11111111-1111-1111-1111-111111111111/contracts')
      .set(mockHeaders)
      .send({
        contract_code: 'CON-001',
        start_date: '2026-10-01',
        end_date: '2025-10-01', // Before start date
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'end_date' })]),
    );
  });
});
