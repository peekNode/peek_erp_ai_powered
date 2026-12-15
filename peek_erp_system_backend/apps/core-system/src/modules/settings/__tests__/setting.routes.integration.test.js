const request = require('supertest');
const express = require('express');

// Mock all controllers used by setting.routes.js
jest.mock('../controllers/category.controller', () => ({
  create: jest.fn((req, res) => res.status(201).json({ success: true })),
  list: jest.fn((req, res) => res.status(200).json([])),
  getOne: jest.fn((req, res) => res.status(200).json({ success: true })),
  update: jest.fn((req, res) => res.status(200).json({ success: true })),
  delete: jest.fn((req, res) => res.status(200).json({ success: true })),
}));

jest.mock('../controllers/definition.controller', () => ({
  create: jest.fn((req, res) => res.status(201).json({ success: true })),
  list: jest.fn((req, res) => res.status(200).json([])),
  getOne: jest.fn((req, res) => res.status(200).json({ success: true })),
  auditLogs: jest.fn((req, res) => res.status(200).json({ success: true, data: [] })),
  update: jest.fn((req, res) => res.status(200).json({ success: true })),
  delete: jest.fn((req, res) => res.status(200).json({ success: true })),
}));

jest.mock('../controllers/value.controller', () => ({
  getEffective: jest.fn((req, res) => res.status(200).json({ success: true })),
  getAll: jest.fn((req, res) => res.status(200).json([])),
  updateBusiness: jest.fn((req, res) => res.status(200).json({ success: true })),
  updateBranch: jest.fn((req, res) => res.status(200).json({ success: true })),
  updateUser: jest.fn((req, res) => res.status(200).json({ success: true })),
}));

// Mock RBAC middleware
jest.mock('../../../middlewares/rbac.middleware', () => ({
  requirePermission: () => (req, res, next) => next(),
}));

const settingRouter = require('../routes/setting.routes');

describe('Setting Routes Integration', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/settings', settingRouter);
  });

  describe('Categories Endpoints', () => {
    it('POST /settings/categories', async () => {
      const resp = await request(app).post('/settings/categories').send({ name: 'test' });
      expect(resp.status).toBe(201);
    });

    it('GET /settings/categories', async () => {
      const resp = await request(app).get('/settings/categories');
      expect(resp.status).toBe(200);
    });

    it('GET /settings/categories/:uuid', async () => {
      const resp = await request(app).get('/settings/categories/uuid');
      expect(resp.status).toBe(200);
    });
  });

  describe('Definitions Endpoints', () => {
    it('POST /settings/definitions', async () => {
      const resp = await request(app).post('/settings/definitions').send({ key: 'test' });
      expect(resp.status).toBe(201);
    });

    it('GET /settings/definitions', async () => {
      const resp = await request(app).get('/settings/definitions');
      expect(resp.status).toBe(200);
    });
  });

  describe('Value Endpoints', () => {
    it('GET /settings/effective', async () => {
      const resp = await request(app)
        .get('/settings/effective')
        .query({ key: 'test', category_uuid: 'id' });
      expect(resp.status).toBe(200);
    });

    it('PATCH /settings/business', async () => {
      const resp = await request(app).patch('/settings/business').send({ value: 'v' });
      expect(resp.status).toBe(200);
    });

    it('PATCH /settings/branch', async () => {
      const resp = await request(app).patch('/settings/branch').send({ value: 'v' });
      expect(resp.status).toBe(200);
    });

    it('PATCH /settings/user', async () => {
      const resp = await request(app).patch('/settings/user').send({ value: 'v' });
      expect(resp.status).toBe(200);
    });
  });
});
