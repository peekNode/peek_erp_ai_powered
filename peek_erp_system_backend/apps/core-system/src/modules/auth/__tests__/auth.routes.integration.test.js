// src/modules/auth/__tests__/auth.routes.integration.test.js

const request = require('supertest');
const express = require('express');

// Mock all controllers used by auth.routes.js
jest.mock('../controllers/auth.controller', () => ({
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
  logoutAll: jest.fn(),
  completeTwoFactorLogin: jest.fn(),
  me: jest.fn(),
}));

jest.mock('../controllers/password.controller', () => ({
  changePassword: jest.fn(),
  forgotPassword: jest.fn(),
  resetPassword: jest.fn(),
}));

jest.mock('../controllers/pin.controller', () => ({
  setPin: jest.fn(),
  changePin: jest.fn(),
  verifyPin: jest.fn(),
}));

jest.mock('../controllers/two-factor.controller', () => ({
  enable: jest.fn(),
  verify: jest.fn(),
  disable: jest.fn(),
}));

// Mock rate-limit middleware as pass-through
jest.mock('../../../middlewares/rate-limit.middleware', () => ({
  loginRateLimit: (req, res, next) => next(),
  otpRateLimit: (req, res, next) => next(),
  passwordResetRateLimit: (req, res, next) => next(),
  passwordResetAddressLimit: (req, res, next) => next(),
}));

const AuthController = require('../controllers/auth.controller');
const authRouter = require('../auth.routes');

describe('Auth Routes', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // mount router
    app.use('/auth', authRouter);

    // simple test error handler
    app.use((err, req, res, next) => {
      res.status(err.status || 500).json({
        message: err.message,
      });
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();

    AuthController.login.mockImplementation((req, res) => {
      res.status(200).json({ mock: 'login' });
    });

    AuthController.refresh.mockImplementation((req, res) => {
      res.status(200).json({ mock: 'refresh' });
    });
  });

  describe('POST /auth/login', () => {
    const payload = {
      email: 'user@example.com',
      password: 'StrongPass123!',
    };

    it('should exist and accept POST requests', async () => {
      const response = await request(app).post('/auth/login').send(payload);

      expect(response.status).toBe(200);
    });

    it('should call AuthController.login', async () => {
      await request(app).post('/auth/login').send(payload);

      expect(AuthController.login).toHaveBeenCalledTimes(1);

      const [req] = AuthController.login.mock.calls[0];
      expect(req.body).toEqual(payload);
    });

    it('should return whatever controller returns', async () => {
      const mockResponse = {
        access_token: 'xyz',
        refresh_token: 'abc',
      };

      AuthController.login.mockImplementationOnce((req, res) => {
        res.status(200).json(mockResponse);
      });

      const response = await request(app).post('/auth/login').send(payload);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResponse);
    });

    it('should forward errors to middleware', async () => {
      AuthController.login.mockImplementationOnce((req, res, next) => {
        const err = new Error('Invalid credentials');
        err.status = 401;
        next(err);
      });

      const response = await request(app).post('/auth/login').send(payload);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('should still work even if body is empty (router does not validate)', async () => {
      const response = await request(app).post('/auth/login').send({});

      expect(response.status).toBe(200);
      expect(AuthController.login).toHaveBeenCalled();
    });
  });

  describe('POST /auth/refresh', () => {
    const payload = {
      refresh_token: 'valid-refresh-token',
    };

    it('should exist and accept POST requests', async () => {
      const response = await request(app).post('/auth/refresh').send(payload);

      expect(response.status).toBe(200);
    });

    it('should call AuthController.refresh', async () => {
      await request(app).post('/auth/refresh').send(payload);

      expect(AuthController.refresh).toHaveBeenCalledTimes(1);

      const [req] = AuthController.refresh.mock.calls[0];
      expect(req.body).toEqual(payload);
    });

    it('should return controller response', async () => {
      const mockResponse = { access_token: 'new-access-token' };

      AuthController.refresh.mockImplementationOnce((req, res) => {
        res.status(200).json(mockResponse);
      });

      const response = await request(app).post('/auth/refresh').send(payload);

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockResponse);
    });

    it('should propagate controller errors', async () => {
      AuthController.refresh.mockImplementationOnce((req, res, next) => {
        const err = new Error('Invalid refresh token');
        err.status = 401;
        next(err);
      });

      const response = await request(app).post('/auth/refresh').send(payload);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid refresh token');
    });
  });

  describe('General router behavior', () => {
    it('should return 404 for unsupported methods', async () => {
      const login = await request(app).get('/auth/login');
      const refresh = await request(app).get('/auth/refresh');

      expect(login.status).toBe(404);
      expect(refresh.status).toBe(404);
    });

    it('should return 404 for unknown routes', async () => {
      const response = await request(app).post('/auth/login/invalid');

      expect(response.status).toBe(404);
    });

    it('should parse JSON body correctly', async () => {
      const payload = {
        email: 'test@example.com',
        password: 'pass123',
      };

      await request(app).post('/auth/login').send(payload).set('Content-Type', 'application/json');

      expect(AuthController.login).toHaveBeenCalled();
      expect(AuthController.login.mock.calls[0][0].body).toEqual(payload);
    });
  });

  describe('GET /auth/me', () => {
    it('should exist and accept GET requests', async () => {
      AuthController.me.mockImplementationOnce((req, res) => {
        res.status(200).json({ mock: 'me' });
      });

      const response = await request(app).get('/auth/me');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ mock: 'me' });
    });

    it('should call AuthController.me', async () => {
      AuthController.me.mockImplementationOnce((req, res) => {
        res.status(200).json({ mock: 'me' });
      });

      await request(app).get('/auth/me');

      expect(AuthController.me).toHaveBeenCalledTimes(1);
    });

    it('should propagating errors', async () => {
      AuthController.me.mockImplementationOnce((req, res, next) => {
        const err = new Error('Unauthorized');
        err.status = 401;
        next(err);
      });

      const response = await request(app).get('/auth/me');

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Unauthorized');
    });
  });
});
