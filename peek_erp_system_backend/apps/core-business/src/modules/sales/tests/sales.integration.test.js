/**
 * sales.integration.test.js
 *
 * Integration tests targeting the API boundary.
 * Verifies gateway guard, input validation, and correct error propagation
 * without touching the real database (service layer is mocked).
 */

const request = require('supertest');
const express = require('express');
const salesRoutes = require('../routes/index');
const errorHandler = require('../../../middlewares/error.middleware');

// ── Mock service layer to prevent real DB / orchestrator calls ────────────────
jest.mock('../services/sales.service', () => ({
  createSale: jest.fn(),
  listSales: jest.fn(),
  getById: jest.fn(),
}));
jest.mock('../services/return.service', () => ({
  createReturn: jest.fn(),
  approveReturn: jest.fn(),
  rejectReturn: jest.fn(),
}));

const salesService = require('../services/sales.service');
const returnService = require('../services/return.service');

describe('Sales API — Integration Tests', () => {
  let app;

  const GATEWAY_HEADERS = {
    'x-gateway-secret': process.env.GATEWAY_SECRET || 'default-secret',
    'x-user-uuid': 'user-aaa',
    'x-business-id': 'biz-aaa',
    'x-branch-id': 'branch-aaa',
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/sales', salesRoutes);
    app.use(errorHandler);
  });

  afterEach(() => jest.clearAllMocks());

  // ── Gateway Guard ────────────────────────────────────────────────────────────
  describe('Gateway Guard', () => {
    it('[POST] /api/v1/sales — blocks requests missing x-gateway-secret', async () => {
      const res = await request(app)
        .post('/api/v1/sales')
        .send({ sales_no: 'SL-001', payment_method: 'cash', items: [] });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('[PUT] /api/v1/sales/returns/:id/approve — blocks without gateway header', async () => {
      const res = await request(app).put(
        '/api/v1/sales/returns/11111111-1111-1111-1111-111111111111/approve',
      );
      expect(res.status).toBe(403);
    });
  });

  // ── Input Validation ─────────────────────────────────────────────────────────
  describe('Create Sale — Validation', () => {
    it('rejects when both items and non_stock_items are empty', async () => {
      const res = await request(app)
        .post('/api/v1/sales')
        .set(GATEWAY_HEADERS)
        .send({ sales_no: 'SL-002', payment_method: 'cash', items: [], non_stock_items: [] });

      expect(res.status).toBe(400);
    });

    it('rejects bank payment without bank_uuid', async () => {
      const res = await request(app)
        .post('/api/v1/sales')
        .set(GATEWAY_HEADERS)
        .send({
          sales_no: 'SL-003',
          payment_method: 'bank',
          // bank_uuid intentionally omitted
          items: [
            { stock_uuid: '11111111-1111-1111-1111-111111111111', quantity: 1, selling_price: 50 },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.details).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'bank_uuid' })]),
      );
    });

    it('rejects invalid payment_method', async () => {
      const res = await request(app)
        .post('/api/v1/sales')
        .set(GATEWAY_HEADERS)
        .send({
          sales_no: 'SL-004',
          payment_method: 'bitcoin',
          items: [
            { stock_uuid: '11111111-1111-1111-1111-111111111111', quantity: 1, selling_price: 50 },
          ],
        });

      expect(res.status).toBe(400);
    });
  });

  // ── Successful Sale ──────────────────────────────────────────────────────────
  describe('Create Sale — Success', () => {
    it('returns 201 and the created sale on a valid payload', async () => {
      const mockSale = { uuid: 'sale-uuid-1', sales_no: 'SL-005', status: 'completed' };
      salesService.createSale.mockResolvedValue(mockSale);

      const res = await request(app)
        .post('/api/v1/sales')
        .set(GATEWAY_HEADERS)
        .send({
          sales_no: 'SL-005',
          payment_method: 'cash',
          items: [
            { stock_uuid: '11111111-1111-1111-1111-111111111111', quantity: 2, selling_price: 75 },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.uuid).toBe('sale-uuid-1');
    });

    it('accepts a sale with only non_stock_items', async () => {
      const mockSale = { uuid: 'sale-uuid-ns', sales_no: 'SL-NS-1', status: 'completed' };
      salesService.createSale.mockResolvedValue(mockSale);

      const res = await request(app)
        .post('/api/v1/sales')
        .set(GATEWAY_HEADERS)
        .send({
          sales_no: 'SL-NS-1',
          payment_method: 'cash',
          items: [],
          non_stock_items: [
            {
              name: 'Manual item',
              unit: 'pcs',
              quantity: 2,
              cost_per_unit: 25,
              selling_price: 50,
              discount_per_unit: 0,
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.uuid).toBe('sale-uuid-ns');
    });
  });

  // ── Returns ──────────────────────────────────────────────────────────────────
  describe('Create Return — Validation', () => {
    it('rejects return when both items and non_stock_items are empty', async () => {
      const res = await request(app).post('/api/v1/sales/returns').set(GATEWAY_HEADERS).send({
        sales_return_code: 'SR-001',
        sales_uuid: '11111111-1111-1111-1111-111111111111',
        refund_method: 'cash',
        items: [],
        non_stock_items: [],
      });

      expect(res.status).toBe(400);
    });
  });

  describe('Approve Return — Success', () => {
    it('returns 200 on a valid approval request', async () => {
      returnService.approveReturn.mockResolvedValue(true);

      const res = await request(app)
        .put('/api/v1/sales/returns/22222222-2222-2222-2222-222222222222/approve')
        .set(GATEWAY_HEADERS);

      expect(res.status).toBe(200);
      expect(returnService.approveReturn).toHaveBeenCalledWith(
        '22222222-2222-2222-2222-222222222222',
      );
    });
  });
});
