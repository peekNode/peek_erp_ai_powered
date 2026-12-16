// src/modules/auth/__tests__/auth.controller.test.js

const AuthController = require('../../controllers/auth.controller');
const AuthService = require('../../services/auth.service');
const AuthValidator = require('../../validators/auth.validator');
const ApiResponse = require('../../../../utils/ApiResponse');

jest.mock('../../services/auth.service');
jest.mock('../../validators/auth.validator');
jest.mock('../../../../utils/ApiResponse');

describe('AuthController', () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    mockReq = {
      body: {},
      context: { user_uuid: '550e8400-e29b-41d4-a716-446655440000' },
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest-test' },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    mockNext = jest.fn();

    // Reset mocks
    jest.clearAllMocks();

    // Default ApiResponse mocks
    ApiResponse.success.mockImplementation((data, message) => ({
      success: true,
      message,
      data,
    }));
  });

  describe('login', () => {
    const validLoginBody = {
      email: 'user@example.com',
      password: 'StrongPass123!',
    };

    it('should call validator → service → return success response on valid login', async () => {
      mockReq.body = validLoginBody;

      const mockTokens = {
        access_token: 'mock-access-xyz',
        refresh_token: 'mock-refresh-abc',
        expires_in: 900,
      };

      AuthValidator.validateLogin.mockImplementation(() => {});
      AuthService.login.mockResolvedValue(mockTokens);

      await AuthController.login(mockReq, mockRes, mockNext);

      expect(AuthValidator.validateLogin).toHaveBeenCalledWith(validLoginBody);
      expect(AuthService.login).toHaveBeenCalledWith('user@example.com', 'StrongPass123!', {
        remember: false,
        ip: '127.0.0.1',
        userAgent: 'jest-test',
      });
      expect(ApiResponse.success).toHaveBeenCalledWith(mockTokens, 'Login successful');
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: 'Login successful',
        data: mockTokens,
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should pass validation errors to next middleware', async () => {
      mockReq.body = { email: 'invalid' };

      const validationError = new Error('Email and password required');
      AuthValidator.validateLogin.mockImplementation(() => {
        throw validationError;
      });

      await AuthController.login(mockReq, mockRes, mockNext);

      expect(AuthValidator.validateLogin).toHaveBeenCalled();
      expect(AuthService.login).not.toHaveBeenCalled();
      expect(mockRes.json).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledWith(validationError);
    });

    it('should pass service errors (invalid credentials, locked, etc.) to next', async () => {
      mockReq.body = validLoginBody;

      const serviceError = new Error('Invalid credentials');
      serviceError.statusCode = 401;

      AuthValidator.validateLogin.mockImplementation(() => {});
      AuthService.login.mockRejectedValue(serviceError);

      await AuthController.login(mockReq, mockRes, mockNext);

      expect(AuthService.login).toHaveBeenCalled();
      expect(mockRes.json).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledWith(serviceError);
    });

    it('should handle unexpected internal errors', async () => {
      mockReq.body = validLoginBody;

      const crashError = new Error('Database connection lost');
      AuthValidator.validateLogin.mockImplementation(() => {});
      AuthService.login.mockRejectedValue(crashError);

      await AuthController.login(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(crashError);
    });
  });

  describe('refresh', () => {
    const validRefreshBody = {
      refresh_token: 'valid-refresh-token-string',
    };

    it('should validate → refresh token → return new access token', async () => {
      mockReq.body = validRefreshBody;

      const mockResult = {
        access_token: 'new-access-token-789',
      };

      AuthValidator.validateRefresh.mockImplementation(() => {});
      AuthService.refresh.mockResolvedValue(mockResult);

      await AuthController.refresh(mockReq, mockRes, mockNext);

      expect(AuthValidator.validateRefresh).toHaveBeenCalledWith(validRefreshBody);
      expect(AuthService.refresh).toHaveBeenCalledWith('valid-refresh-token-string', {
        ip: '127.0.0.1',
        userAgent: 'jest-test',
      });
      expect(ApiResponse.success).toHaveBeenCalledWith(mockResult, 'Token refreshed');
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: 'Token refreshed',
        data: mockResult,
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should pass refresh validation errors to next', async () => {
      mockReq.body = { wrong_field: 'abc' };

      const valError = new Error('Refresh token required');
      AuthValidator.validateRefresh.mockImplementation(() => {
        throw valError;
      });

      await AuthController.refresh(mockReq, mockRes, mockNext);

      expect(AuthValidator.validateRefresh).toHaveBeenCalled();
      expect(AuthService.refresh).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledWith(valError);
    });

    it('should pass invalid/expired refresh token errors to next', async () => {
      mockReq.body = validRefreshBody;

      const refreshError = new Error('Invalid refresh token');
      refreshError.statusCode = 401;

      AuthValidator.validateRefresh.mockImplementation(() => {});
      AuthService.refresh.mockRejectedValue(refreshError);

      await AuthController.refresh(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(refreshError);
      expect(mockRes.json).not.toHaveBeenCalled();
    });
  });

  describe('General controller behavior', () => {
    it('should never call res.status() directly (relies on error middleware)', async () => {
      mockReq.body = { email: 'test@example.com', password: 'pass' };

      AuthValidator.validateLogin.mockImplementation(() => {});
      AuthService.login.mockResolvedValue({});

      await AuthController.login(mockReq, mockRes, mockNext);

      expect(mockRes.status).not.toHaveBeenCalled();
      // only .json() is used for success
    });

    it('should pass all errors to next() for centralized handling', async () => {
      const controllers = [AuthController.login, AuthController.refresh];

      for (const controller of controllers) {
        mockReq.body = {};
        const someError = new Error('Random crash');

        AuthValidator.validateLogin.mockImplementation(() => {
          throw someError;
        });

        await controller(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledWith(someError);
      }
    });
  });
});
