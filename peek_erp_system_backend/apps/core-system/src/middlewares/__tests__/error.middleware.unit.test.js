// src/middlewares/__tests__/error.middleware.test.js

const errorMiddleware = require('../error.middleware');
const ApiError = require('../../utils/ApiError');
const ApiResponse = require('../../utils/ApiResponse');
const logger = require('../../globals/logger');

// Mock dependencies
jest.mock('../../globals/logger', () => ({
  error: jest.fn(),
}));

jest.mock('../../utils/ApiResponse', () => ({
  error: jest.fn((message, errorCode, data, traceId) => ({
    success: false,
    message,
    errorCode,
    data,
    traceId,
  })),
}));

describe('errorMiddleware', () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    mockReq = {
      context: { trace_id: 'test-trace-123' },
      method: 'POST',
      originalUrl: '/api/v1/users',
      body: { email: 'test@example.com' },
      params: { id: '456' },
      query: { role: 'admin' },
      headers: { 'x-request-id': 'fallback-trace-999' },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    mockNext = jest.fn();

    // Clear mocks
    logger.error.mockClear();
    ApiResponse.error.mockClear();
  });

  it('should handle ApiError instances correctly', () => {
    const apiErr = new ApiError(403, 'Forbidden action', 'FORBIDDEN');

    errorMiddleware(apiErr, mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(ApiResponse.error).toHaveBeenCalledWith(
      'Forbidden action',
      'FORBIDDEN',
      null,
      'test-trace-123',
    );
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: 'Forbidden action',
        errorCode: 'FORBIDDEN',
        traceId: 'test-trace-123',
      }),
    );

    expect(logger.error).toHaveBeenCalledWith(
      '[ERROR]',
      expect.objectContaining({
        traceId: 'test-trace-123',
        statusCode: 403,
        errorCode: 'FORBIDDEN',
        method: 'POST',
        path: '/api/v1/users',
      }),
    );
  });

  it('should handle SequelizeValidationError', () => {
    const validationErr = new Error('Validation failed');
    validationErr.name = 'SequelizeValidationError';

    errorMiddleware(validationErr, mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(ApiResponse.error).toHaveBeenCalledWith(
      'Validation failed',
      'VALIDATION_ERROR',
      null,
      'test-trace-123',
    );
    expect(logger.error).toHaveBeenCalledWith(
      '[ERROR]',
      expect.objectContaining({
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
      }),
    );
  });

  it('should handle SequelizeUniqueConstraintError', () => {
    const uniqueErr = new Error('email must be unique');
    uniqueErr.name = 'SequelizeUniqueConstraintError';

    errorMiddleware(uniqueErr, mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(409);
    expect(ApiResponse.error).toHaveBeenCalledWith(
      'Duplicate resource',
      'DUPLICATE_RESOURCE',
      null,
      'test-trace-123',
    );
  });

  it('should fallback to 500 for unknown errors – hide stack in production', () => {
    process.env.NODE_ENV = 'production';

    const unknownErr = new Error('Something broke badly');
    unknownErr.stack = 'Error stack trace here...';

    errorMiddleware(unknownErr, mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(ApiResponse.error).toHaveBeenCalledWith(
      'Internal Server Error',
      'SERVER_ERROR',
      null,
      'test-trace-123',
    );

    expect(logger.error).toHaveBeenCalledWith(
      '[ERROR]',
      expect.objectContaining({
        statusCode: 500,
        errorCode: 'SERVER_ERROR',
        message: 'Something broke badly',
        stack: undefined, // hidden in production
      }),
    );
  });

  it('should include error message & stack in development mode', () => {
    process.env.NODE_ENV = 'development';

    const devErr = new Error('Database timeout');
    devErr.stack = 'Error: Database timeout\n    at ...';

    errorMiddleware(devErr, mockReq, mockRes, mockNext);

    expect(ApiResponse.error).toHaveBeenCalledWith(
      'Database timeout',
      'SERVER_ERROR',
      null,
      'test-trace-123',
    );

    expect(logger.error).toHaveBeenCalledWith(
      '[ERROR]',
      expect.objectContaining({
        message: 'Database timeout',
        stack: expect.stringContaining('Database timeout'),
      }),
    );
  });

  it('should fallback to header x-request-id when context.trace_id is missing', () => {
    mockReq.context = {}; // simulate missing context

    const err = new Error('Test error');

    errorMiddleware(err, mockReq, mockRes, mockNext);

    expect(logger.error).toHaveBeenCalledWith(
      '[ERROR]',
      expect.objectContaining({
        traceId: 'fallback-trace-999',
      }),
    );

    expect(ApiResponse.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      null,
      'fallback-trace-999',
    );
  });

  it('should use null traceId when nothing is available', () => {
    mockReq.context = {};
    mockReq.headers = {};

    const err = new Error('No trace');

    errorMiddleware(err, mockReq, mockRes, mockNext);

    expect(logger.error).toHaveBeenCalledWith(
      '[ERROR]',
      expect.objectContaining({
        traceId: null,
      }),
    );

    expect(ApiResponse.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      null,
      null,
    );
  });

  it('should not crash when req.body/params/query are undefined', () => {
    mockReq.body = undefined;
    mockReq.params = undefined;
    mockReq.query = undefined;

    const err = new ApiError(401, 'Unauthorized', 'UNAUTHORIZED');

    expect(() => {
      errorMiddleware(err, mockReq, mockRes, mockNext);
    }).not.toThrow();

    expect(logger.error).toHaveBeenCalled();
  });

  it('should handle JWT errors with 401', () => {
    const jwtErr = new Error('jwt expired');
    jwtErr.name = 'TokenExpiredError';

    errorMiddleware(jwtErr, mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(401);
    expect(ApiResponse.error).toHaveBeenCalledWith(
      'Invalid or expired token',
      'AUTH_TOKEN_INVALID',
      null,
      'test-trace-123',
    );
  });
});
