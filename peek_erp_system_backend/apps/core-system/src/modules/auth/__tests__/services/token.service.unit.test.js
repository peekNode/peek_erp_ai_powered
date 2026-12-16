// src/modules/auth/__tests__/token.service.test.js

// ───────────────────────────────────────────────
// Mocks
// ───────────────────────────────────────────────

jest.mock('jsonwebtoken');

jest.mock('../../policies/token.policy', () => ({
  accessExpiry: jest.fn(() => '15m'),
  refreshExpiry: jest.fn(() => '7d'),
}));

jest.mock('../../../../config/env', () => ({
  get JWT_SECRET() {
    return 'access-secret-key-for-tests-2026';
  },
  get JWT_REFRESH_SECRET() {
    return 'refresh-secret-key-for-tests-2026';
  },
}));

const jwt = require('jsonwebtoken');
const TokenService = require('../../services/token.service');
const TokenPolicy = require('../../policies/token.policy');

describe('TokenService', () => {
  const mockUser = {
    uuid: '550e8400-e29b-41d4-a716-446655440000',
    account_type: 'internal',
    userRoles: [{ role: { name: 'ADMIN' } }],
    roles: ['ADMIN'],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();

    // Default happy-path mocks
    jwt.sign.mockImplementation((payload, secret, options) => {
      return `jwt.${Buffer.from(JSON.stringify(payload)).toString('base64')}.${options.expiresIn}`;
    });

    jwt.verify.mockImplementation((token, secret) => {
      if (token.startsWith('jwt.')) {
        const payloadPart = token.split('.')[1];
        const decoded = JSON.parse(Buffer.from(payloadPart, 'base64').toString());
        return decoded;
      }
      throw new Error('Invalid token');
    });
  });

  describe('generateAccessToken', () => {
    it('generates access token with correct payload', () => {
      const token = TokenService.generateAccessToken(mockUser);

      expect(jwt.sign).toHaveBeenCalledWith(
        {
          sub: mockUser.uuid,
          type: mockUser.account_type,
          roles: mockUser.roles,
        },
        'access-secret-key-for-tests-2026',
        { expiresIn: '15m' },
      );

      expect(token).toMatch(/^jwt\.[A-Za-z0-9+/=]+\.15m$/);
    });

    it('uses expiry value returned by TokenPolicy.accessExpiry()', () => {
      TokenPolicy.accessExpiry.mockReturnValueOnce('20m');

      TokenService.generateAccessToken(mockUser);

      expect(jwt.sign).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(String),
        expect.objectContaining({ expiresIn: '20m' }),
      );
    });

    it('throws meaningful error when JWT_SECRET is missing', () => {
      // Temporarily override the mock
      jest.spyOn(require('../../../../config/env'), 'JWT_SECRET', 'get').mockReturnValue(undefined);

      expect(() => TokenService.generateAccessToken(mockUser)).toThrow('JWT_SECRET is not defined');
    });

    it('does not include sensitive fields in payload', () => {
      TokenService.generateAccessToken(mockUser);

      const [payload] = jwt.sign.mock.calls[0];
      expect(payload).not.toHaveProperty('password');
      expect(payload).not.toHaveProperty('email');
      expect(payload).toMatchObject({
        sub: expect.any(String),
        type: expect.any(String),
      });
    });
  });

  describe('generateRefreshToken', () => {
    it('generates refresh token with minimal payload', () => {
      const token = TokenService.generateRefreshToken(mockUser);

      expect(jwt.sign).toHaveBeenCalledWith(
        {
          sub: mockUser.uuid,
          type: 'refresh',
        },
        'refresh-secret-key-for-tests-2026',
        { expiresIn: '7d', jwtid: expect.any(String) },
      );

      expect(token).toMatch(/^jwt\.[A-Za-z0-9+/=]+\.7d$/);
    });

    it('uses expiry from TokenPolicy.refreshExpiry()', () => {
      TokenPolicy.refreshExpiry.mockReturnValueOnce('14d');

      TokenService.generateRefreshToken(mockUser);

      expect(jwt.sign).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(String),
        expect.objectContaining({ expiresIn: '14d' }),
      );
    });

    it('throws when JWT_REFRESH_SECRET is not set', () => {
      jest
        .spyOn(require('../../../../config/env'), 'JWT_REFRESH_SECRET', 'get')
        .mockReturnValue(undefined);

      expect(() => TokenService.generateRefreshToken(mockUser)).toThrow(
        'JWT_REFRESH_SECRET is not defined',
      );
    });

    it('does not leak account_type in refresh token', () => {
      TokenService.generateRefreshToken(mockUser);

      const [payload] = jwt.sign.mock.calls[0];
      expect(payload.type).toBe('refresh');
      expect(payload).not.toHaveProperty('account_type');
    });
  });

  describe('verifyRefreshToken', () => {
    it('successfully verifies valid refresh token', () => {
      const validRefreshToken = TokenService.generateRefreshToken(mockUser);

      const decoded = TokenService.verifyRefreshToken(validRefreshToken);

      expect(decoded).toMatchObject({
        sub: mockUser.uuid,
        type: 'refresh',
      });

      expect(jwt.verify).toHaveBeenCalledWith(
        validRefreshToken,
        'refresh-secret-key-for-tests-2026',
      );
    });

    it('re-throws jwt errors (expired, invalid signature, malformed, etc.)', () => {
      const errorCases = [
        [new jwt.TokenExpiredError('jwt expired', new Date(0)), 'expired'],
        [new jwt.JsonWebTokenError('invalid signature'), 'invalid signature'],
        [new jwt.JsonWebTokenError('jwt malformed'), 'malformed'],
        [new jwt.NotBeforeError('jwt not active', new Date()), 'not before'],
      ];

      for (const [error, description] of errorCases) {
        jwt.verify.mockImplementationOnce(() => {
          throw error;
        });

        expect(() => TokenService.verifyRefreshToken('some-token')).toThrow(error.constructor);

        // Optional: you can also check the exact message if desired
        // expect(() => ...).toThrow(error.message);
      }
    });

    it('rejects token signed with access secret (cross-secret attack)', () => {
      const accessToken = TokenService.generateAccessToken(mockUser);

      // Simulate someone trying to use access token as refresh token
      jwt.verify.mockImplementationOnce((token, secret) => {
        if (secret === 'refresh-secret-key-for-tests-2026') {
          throw new jwt.JsonWebTokenError('invalid signature');
        }
        // would normally succeed with access secret, but we force failure here
        throw new Error('Should not reach here');
      });

      expect(() => TokenService.verifyRefreshToken(accessToken)).toThrow(jwt.JsonWebTokenError);
    });
  });

  describe('Security & consistency invariants', () => {
    it('uses different secrets for access vs refresh tokens', () => {
      TokenService.generateAccessToken(mockUser);
      TokenService.generateRefreshToken(mockUser);

      const accessSecret = jwt.sign.mock.calls[0][1];
      const refreshSecret = jwt.sign.mock.calls[1][1];

      expect(accessSecret).not.toBe(refreshSecret);
    });

    it('never mixes token types in payload', () => {
      TokenService.generateAccessToken(mockUser);
      TokenService.generateRefreshToken(mockUser);

      const accessPayload = jwt.sign.mock.calls[0][0];
      const refreshPayload = jwt.sign.mock.calls[1][0];

      expect(accessPayload.type).not.toBe('refresh');
      expect(refreshPayload.type).toBe('refresh');
    });
  });
});
