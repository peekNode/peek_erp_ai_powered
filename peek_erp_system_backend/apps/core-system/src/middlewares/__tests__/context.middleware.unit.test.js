// src/middlewares/__tests__/context.middleware.test.js

const contextMiddleware = require('../context.middleware');

describe('contextMiddleware', () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    mockReq = {
      headers: {},
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    mockNext = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Basic behavior', () => {
    it('should attach context object to req', () => {
      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context).toBeDefined();
      expect(mockReq.context).toHaveProperty('trace_id');
      expect(mockReq.context).toHaveProperty('user_uuid');
      expect(mockReq.context).toHaveProperty('roles');
      expect(mockReq.context).toHaveProperty('permissions');
      expect(mockReq.context).toHaveProperty('requested_at');

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should make context object frozen (immutable)', () => {
      contextMiddleware(mockReq, mockRes, mockNext);

      expect(Object.isFrozen(mockReq.context)).toBe(true);

      const originalTraceId = mockReq.context.trace_id;

      // Attempt modification
      mockReq.context.trace_id = 'hacked';

      // Value should remain unchanged
      expect(mockReq.context.trace_id).toBe(originalTraceId);
    });
  });

  describe('trace_id generation', () => {
    it('should use x-request-id header when present', () => {
      mockReq.headers['x-request-id'] = 'abc123-trace-xyz';

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.trace_id).toBe('abc123-trace-xyz');
    });

    it('should generate fallback trace_id when header is missing', () => {
      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.trace_id).toMatch(/^req-\d{13}-[a-z0-9]{6}$/);
    });

    it('should generate unique trace_ids on consecutive calls', () => {
      const traceIds = new Set();

      for (let i = 0; i < 10; i++) {
        mockReq = { headers: {} };
        contextMiddleware(mockReq, mockRes, mockNext);
        traceIds.add(mockReq.context.trace_id);
      }

      expect(traceIds.size).toBe(10);
    });
  });

  describe('user_uuid handling', () => {
    it('should set user_uuid from header when present', () => {
      const expectedUuid = '550e8400-e29b-41d4-a716-446655440000';
      mockReq.headers['x-user-uuid'] = expectedUuid;

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.user_uuid).toBe(expectedUuid);
    });

    it('should set user_uuid to null when header is missing', () => {
      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.user_uuid).toBeNull();
    });

    it('should accept empty string as null-ish', () => {
      mockReq.headers['x-user-uuid'] = '';

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.user_uuid).toBe('');
    });
  });

  describe('roles & permissions parsing (safeJSONParse)', () => {
    it('should parse valid JSON array from x-user-roles', () => {
      mockReq.headers['x-user-roles'] = '["admin", "editor", "viewer"]';

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.roles).toEqual(['admin', 'editor', 'viewer']);
    });

    it('should parse valid JSON array from x-user-permissions', () => {
      mockReq.headers['x-user-permissions'] = JSON.stringify([
        'user:read',
        'user:write',
        'payment:process',
      ]);

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.permissions).toEqual(['user:read', 'user:write', 'payment:process']);
    });

    it.each([
      ['invalid json', '{roles: "admin"}'],
      ['not array', '"admin"'],
      ['number', '123'],
      ['object', '{"role":"admin"}'],
      ['malformed', '[1,2,3,'],
    ])('should fallback to empty array on invalid %s', (desc, badValue) => {
      mockReq.headers['x-user-roles'] = badValue;

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.roles).toEqual([]);
    });

    it('should fallback to empty array when header is missing', () => {
      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.roles).toEqual([]);
      expect(mockReq.context.permissions).toEqual([]);
    });

    it('should handle empty string header as empty array', () => {
      mockReq.headers['x-user-roles'] = '';
      mockReq.headers['x-user-permissions'] = '  ';

      contextMiddleware(mockReq, mockRes, mockNext);

      expect(mockReq.context.roles).toEqual([]);
      expect(mockReq.context.permissions).toEqual([]);
    });
  });

  describe('requested_at timestamp', () => {
    it('should set requested_at to a recent Date', () => {
      const before = new Date();

      contextMiddleware(mockReq, mockRes, mockNext);

      const after = new Date();

      expect(mockReq.context.requested_at).toBeInstanceOf(Date);
      expect(mockReq.context.requested_at.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(mockReq.context.requested_at.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe('Edge cases & security considerations', () => {
    it('should not trust malformed UUID in x-user-uuid', () => {
      mockReq.headers['x-user-uuid'] = 'not-a-uuid';

      contextMiddleware(mockReq, mockRes, mockNext);

      // We don't validate UUID format here — that's usually done in auth middleware
      // This test just confirms it's passed through
      expect(mockReq.context.user_uuid).toBe('not-a-uuid');
    });

    it('should handle very large / malicious header values gracefully', () => {
      const hugeString = 'x'.repeat(100_000);
      mockReq.headers['x-user-roles'] = hugeString;

      expect(() => {
        contextMiddleware(mockReq, mockRes, mockNext);
      }).not.toThrow();

      expect(mockReq.context.roles).toEqual([]); // safeJSONParse should catch it
    });
  });
});
