'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Token Routes — Integration Tests
// Tests that all 7 routes are correctly registered and respond with expected
// HTTP status codes. Controllers are mocked to isolate routing behaviour.
// RBAC middleware is bypassed via mock (tested in service unit tests).
// ─────────────────────────────────────────────────────────────────────────────

const request = require('supertest');
const express = require('express');

// ── Mock the controller (route-level isolation) ───────────────────────────────
jest.mock('../controllers/token.controller', () => ({
  create: jest.fn((req, res) => res.status(201).json({ success: true, action: 'create' })),
  list: jest.fn((req, res) => res.status(200).json({ success: true, action: 'list' })),
  getOne: jest.fn((req, res) => res.status(200).json({ success: true, action: 'getOne' })),
  update: jest.fn((req, res) => res.status(200).json({ success: true, action: 'update' })),
  revoke: jest.fn((req, res) => res.status(200).json({ success: true, action: 'revoke' })),
  remove: jest.fn((req, res) => res.status(200).json({ success: true, action: 'remove' })),
  validate: jest.fn((req, res) => res.status(200).json({ success: true, action: 'validate' })),
}));

// ── Mock RBAC (bypass all role checks at route level) ─────────────────────────
jest.mock('../../../middlewares/rbac.middleware', () => ({
  requireRoleType: () => (req, res, next) => next(),
  requirePermission: () => (req, res, next) => next(),
  buildActorContext: () => ({ userUuid: 'test-user', highestRoleType: 'super_admin' }),
}));

const tokenRouter = require('../routes/token.routes');
const TokenController = require('../controllers/token.controller');

describe('Token Routes Integration', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/tokens', tokenRouter);
  });

  beforeEach(() => jest.clearAllMocks());

  // ─────────────────────────────────────────────────────────────────────
  // POST /tokens/validate — must be tested BEFORE /:uuid tests
  // ─────────────────────────────────────────────────────────────────────

  describe('POST /tokens/validate', () => {
    it('responds 200 and calls validate controller', async () => {
      const resp = await request(app)
        .post('/tokens/validate')
        .send({ token: 'tok_TOK-00001234_abc123' });

      expect(resp.status).toBe(200);
      expect(resp.body.action).toBe('validate');
      expect(TokenController.validate).toHaveBeenCalledTimes(1);
    });

    it('does NOT route to getOne when path is /validate', async () => {
      await request(app).post('/tokens/validate').send({ token: 'tok_x_y' });
      expect(TokenController.getOne).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // POST /tokens — Create
  // ─────────────────────────────────────────────────────────────────────

  describe('POST /tokens', () => {
    it('responds 201 and calls create controller', async () => {
      const resp = await request(app).post('/tokens').send({
        name: 'My Key',
        token_type: 'api_key',
      });

      expect(resp.status).toBe(201);
      expect(resp.body.action).toBe('create');
      expect(TokenController.create).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // GET /tokens — List
  // ─────────────────────────────────────────────────────────────────────

  describe('GET /tokens', () => {
    it('responds 200 and calls list controller', async () => {
      const resp = await request(app).get('/tokens');

      expect(resp.status).toBe(200);
      expect(resp.body.action).toBe('list');
      expect(TokenController.list).toHaveBeenCalledTimes(1);
    });

    it('supports query filters without error', async () => {
      const resp = await request(app)
        .get('/tokens')
        .query({ is_active: 'true', token_type: 'api_key', page: 1, limit: 10 });

      expect(resp.status).toBe(200);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // GET /tokens/:uuid — Get One
  // ─────────────────────────────────────────────────────────────────────

  describe('GET /tokens/:uuid', () => {
    it('responds 200 and calls getOne controller', async () => {
      const resp = await request(app).get('/tokens/550e8400-e29b-41d4-a716-446655440000');

      expect(resp.status).toBe(200);
      expect(resp.body.action).toBe('getOne');
      expect(TokenController.getOne).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // PATCH /tokens/:uuid — Update
  // ─────────────────────────────────────────────────────────────────────

  describe('PATCH /tokens/:uuid', () => {
    it('responds 200 and calls update controller', async () => {
      const resp = await request(app)
        .patch('/tokens/550e8400-e29b-41d4-a716-446655440000')
        .send({ name: 'Updated Name' });

      expect(resp.status).toBe(200);
      expect(resp.body.action).toBe('update');
      expect(TokenController.update).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // POST /tokens/:uuid/revoke — Revoke
  // ─────────────────────────────────────────────────────────────────────

  describe('POST /tokens/:uuid/revoke', () => {
    it('responds 200 and calls revoke controller', async () => {
      const resp = await request(app).post('/tokens/550e8400-e29b-41d4-a716-446655440000/revoke');

      expect(resp.status).toBe(200);
      expect(resp.body.action).toBe('revoke');
      expect(TokenController.revoke).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // DELETE /tokens/:uuid — Remove
  // ─────────────────────────────────────────────────────────────────────

  describe('DELETE /tokens/:uuid', () => {
    it('responds 200 and calls remove controller', async () => {
      const resp = await request(app).delete('/tokens/550e8400-e29b-41d4-a716-446655440000');

      expect(resp.status).toBe(200);
      expect(resp.body.action).toBe('remove');
      expect(TokenController.remove).toHaveBeenCalledTimes(1);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Path collision guard — /validate MUST NOT match /:uuid
  // ─────────────────────────────────────────────────────────────────────

  describe('Route ordering guard', () => {
    it('POST /tokens/validate does not invoke the /:uuid/revoke handler', async () => {
      await request(app).post('/tokens/validate').send({ token: 'tok_x_y' });
      expect(TokenController.revoke).not.toHaveBeenCalled();
    });
  });
});
