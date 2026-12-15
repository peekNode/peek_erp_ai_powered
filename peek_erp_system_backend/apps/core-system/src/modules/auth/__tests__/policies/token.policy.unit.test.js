// src/modules/auth/__tests__/token.policy.test.js
// (or place it in utils/__tests__ or wherever fits your structure)

const TokenPolicy = require('../../policies/token.policy'); // adjust path as needed

// Mock the constants module
jest.mock('../../constants/auth.constants', () => ({
  ACCESS_TOKEN_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',
}));

describe('TokenPolicy', () => {
  describe('accessExpiry()', () => {
    it('should return the configured access token expiry value', () => {
      const result = TokenPolicy.accessExpiry();

      expect(result).toBe('15m');
      expect(typeof result).toBe('string');
      expect(result).toMatch(/^\d+[smhd]$/); // basic format check: number + unit
    });

    it('should return the exact value from constants (no transformation)', () => {
      // This test ensures the method is a simple getter
      const constants = require('../../constants/auth.constants');
      expect(TokenPolicy.accessExpiry()).toBe(constants.ACCESS_TOKEN_EXPIRES_IN);
    });

    it('should not return a number or milliseconds by default', () => {
      // Most auth libs use string duration format (ms, s, m, h, d)
      const expiry = TokenPolicy.accessExpiry();
      expect(typeof expiry).not.toBe('number');
      expect(isNaN(Number(expiry))).toBe(true); // not a plain number
    });
  });

  describe('refreshExpiry()', () => {
    it('should return the configured refresh token expiry value', () => {
      const result = TokenPolicy.refreshExpiry();

      expect(result).toBe('7d');
      expect(typeof result).toBe('string');
      expect(result).toMatch(/^\d+[smhd]$/);
    });

    it('should return the exact value from constants', () => {
      const constants = require('../../constants/auth.constants');
      expect(TokenPolicy.refreshExpiry()).toBe(constants.REFRESH_TOKEN_EXPIRES_IN);
    });

    it('should allow different value from access token', () => {
      // Important: refresh tokens are usually much longer-lived
      expect(TokenPolicy.accessExpiry()).not.toBe(TokenPolicy.refreshExpiry());
      expect(TokenPolicy.refreshExpiry()).toMatch(/d$/); // days
      expect(TokenPolicy.accessExpiry()).toMatch(/m$/); // minutes
    });
  });

  describe('General behavior & future-proofing', () => {
    it('should have exactly two static methods', () => {
      const methods = Object.getOwnPropertyNames(TokenPolicy).filter(
        (prop) => typeof TokenPolicy[prop] === 'function' && prop !== 'length',
      );

      expect(methods).toEqual(expect.arrayContaining(['accessExpiry', 'refreshExpiry']));
      expect(methods.length).toBe(2);
    });

    it('should not allow instantiation (static class pattern)', () => {
      expect(() => {
        // eslint-disable-next-line no-new
        new TokenPolicy();
      }).toThrow(); // or at least not useful
    });

    it('should return consistent values on multiple calls', () => {
      const firstAccess = TokenPolicy.accessExpiry();
      const secondAccess = TokenPolicy.accessExpiry();

      expect(firstAccess).toBe(secondAccess);

      const firstRefresh = TokenPolicy.refreshExpiry();
      const secondRefresh = TokenPolicy.refreshExpiry();

      expect(firstRefresh).toBe(secondRefresh);
    });
  });

  // Optional: If you ever want to test with different constant values
  describe('with mocked different constants', () => {
    beforeEach(() => {
      jest.resetModules();
      jest.doMock('../../constants/auth.constants', () => ({
        ACCESS_TOKEN_EXPIRES_IN: '30m',
        REFRESH_TOKEN_EXPIRES_IN: '30d',
      }));
    });

    it('should reflect mocked longer values', () => {
      // Re-require after mock reset
      const TokenPolicyReloaded = require('../../policies/token.policy');

      expect(TokenPolicyReloaded.accessExpiry()).toBe('30m');
      expect(TokenPolicyReloaded.refreshExpiry()).toBe('30d');
    });
  });
});
