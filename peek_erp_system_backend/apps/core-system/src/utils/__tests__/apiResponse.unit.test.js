// src/utils/__tests__/api-response.test.js

const ApiResponse = require('../ApiResponse');

describe('ApiResponse', () => {
  describe('constructor', () => {
    it('should create instance with all provided fields', () => {
      const response = new ApiResponse({
        success: true,
        message: 'Operation completed',
        data: { id: 123, name: 'Test' },
        errorCode: null,
        traceId: 'req-abc123-xyz',
      });

      expect(response).toEqual({
        success: true,
        message: 'Operation completed',
        data: { id: 123, name: 'Test' },
        errorCode: null,
        traceId: 'req-abc123-xyz',
      });
    });

    it('should allow partial construction (defaults)', () => {
      const response = new ApiResponse({
        success: false,
        message: 'Something went wrong',
      });

      expect(response).toEqual({
        success: false,
        message: 'Something went wrong',
        data: null,
        errorCode: null,
        traceId: null,
      });
    });

    it('should allow empty constructor (all null/undefined)', () => {
      const response = new ApiResponse({});

      expect(response.success).toBeUndefined(); // note: not set at all
      expect(response.message).toBeNull();
      expect(response.data).toBeNull();
      expect(response.errorCode).toBeNull();
      expect(response.traceId).toBeNull();
    });
  });

  describe('static .success()', () => {
    it('should create success response with defaults', () => {
      const res = ApiResponse.success();

      expect(res).toEqual({
        success: true,
        message: 'Success',
        data: null,
        errorCode: null,
        traceId: null,
      });
    });

    it('should accept custom data and message', () => {
      const payload = { userId: 'u-123', role: 'admin' };
      const res = ApiResponse.success(payload, 'User fetched successfully', 'trace-456');

      expect(res).toEqual({
        success: true,
        message: 'User fetched successfully',
        data: payload,
        errorCode: null,
        traceId: 'trace-456',
      });
    });

    it('should allow null/undefined data without issues', () => {
      const res = ApiResponse.success(null, 'No content');

      expect(res.data).toBeNull();
      expect(res.message).toBe('No content');
    });
  });

  describe('static .error()', () => {
    it('should create error response with defaults', () => {
      const res = ApiResponse.error();

      expect(res).toEqual({
        success: false,
        message: 'Error',
        errorCode: 'SERVER_ERROR',
        traceId: null,
        data: null,
      });
    });

    it('should accept custom message, code and traceId', () => {
      const res = ApiResponse.error(
        'Invalid credentials',
        'AUTH_INVALID_CREDENTIALS',
        null,
        'req-789-def',
      );

      expect(res).toEqual({
        success: false,
        message: 'Invalid credentials',
        errorCode: 'AUTH_INVALID_CREDENTIALS',
        traceId: 'req-789-def',
        data: null,
      });
    });

    it('should allow minimal error (only message)', () => {
      const res = ApiResponse.error('Not found');

      expect(res).toEqual({
        success: false,
        message: 'Not found',
        errorCode: 'SERVER_ERROR', // default preserved
        traceId: null,
        data: null,
      });
    });
  });

  describe('Immutability & shape consistency', () => {
    it('should be possible to freeze the instance', () => {
      const res = ApiResponse.success({ count: 42 });
      Object.freeze(res);

      // Use strict mode to force throw on assignment
      const strictAssign = () => {
        'use strict';
        res.message = 'changed';
      };

      expect(strictAssign).toThrow(TypeError); // or just .toThrow()

      expect(res.message).toBe('Success'); // unchanged
    });

    it('should always have the same five known properties', () => {
      const cases = [
        ApiResponse.success(),
        ApiResponse.success({}),
        ApiResponse.error(),
        ApiResponse.error('Oops', 'BAD_REQUEST'),
        new ApiResponse({ success: true }),
      ];

      for (const res of cases) {
        const keys = Object.keys(res);
        expect(keys).toEqual(
          expect.arrayContaining(['success', 'message', 'data', 'errorCode', 'traceId']),
        );
        expect(keys.length).toBeLessThanOrEqual(5);
      }
    });
  });

  describe('Real-world usage patterns', () => {
    it('typical success with data', () => {
      const users = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ];
      const res = ApiResponse.success(users, 'Users retrieved');

      expect(res.success).toBe(true);
      expect(res.data).toHaveLength(2);
      expect(res.message).toBe('Users retrieved');
    });

    it('typical error with trace ID from middleware', () => {
      const traceId = 'req-1678901234567-abcdef';
      const res = ApiResponse.error('Rate limit exceeded', 'RATE_LIMIT_EXCEEDED', null, traceId);

      expect(res.traceId).toBe(traceId);
      expect(res.errorCode).toBe('RATE_LIMIT_EXCEEDED');
    });

    it('can be serialized to JSON cleanly', () => {
      const res = ApiResponse.success({ token: 'xyz123' }, 'Login successful', 'trace-999');

      const json = JSON.stringify(res);
      const parsed = JSON.parse(json);

      expect(parsed).toEqual({
        success: true,
        message: 'Login successful',
        data: { token: 'xyz123' },
        errorCode: null,
        traceId: 'trace-999',
      });
    });
  });
});
