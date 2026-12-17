// src/modules/auth/__tests__/services/auth.service.unit.test.js

const AuthService = require('../../services/auth.service');
const PasswordService = require('../../services/password.service');
const LockoutService = require('../../services/lockout.service');
const TokenService = require('../../services/token.service');
const AuditService = require('../../services/audit.service');

jest.mock('../../../../models', () => ({
  User: {
    findOne: jest.fn(),
    findByPk: jest.fn(),
  },
  UserSecurity: {
    findOne: jest.fn(),
  },
}));

const { User, UserSecurity } = require('../../../../models');

jest.mock('../../services/password.service', () => ({
  verify: jest.fn(),
}));

jest.mock('../../services/lockout.service', () => ({
  recordFailedAttempt: jest.fn(),
  resetAttempts: jest.fn(),
}));

jest.mock('../../services/token.service', () => ({
  generateAccessToken: jest.fn(),
  generateRefreshToken: jest.fn(),
  verifyRefreshToken: jest.fn(),
  validateAndLoadRefreshToken: jest.fn(),
  storeRefreshToken: jest.fn(),
  revokeToken: jest.fn(),
}));

jest.mock('../../services/audit.service', () => ({
  log: jest.fn(),
}));

jest.mock('../../../subscription/services/subscriptionAccess.service', () => ({ assertMaySignIn: jest.fn() }));

describe('AuthService', () => {
  const createUser = () => ({
    uuid: '550e8400-e29b-41d4-a716-446655440000',
    email: 'test@example.com',
    status: 'active',
    account_type: 'internal',
  });

  const createSecurity = () => ({
    user_uuid: '550e8400-e29b-41d4-a716-446655440000',
    password_hash: '$2b$12$validhashhere',
    failed_login_count: 0,
    lockout_until: null,
    two_factor_enabled: false,
    update: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue(undefined),
  });

  let mockUser;
  let mockSecurity;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();

    mockUser = createUser();
    mockSecurity = createSecurity();

    User.findOne.mockResolvedValue(mockUser);
    User.findByPk.mockResolvedValue(mockUser);
    UserSecurity.findOne.mockResolvedValue(mockSecurity);

    PasswordService.verify.mockResolvedValue(true);

    LockoutService.recordFailedAttempt.mockResolvedValue(undefined);
    LockoutService.resetAttempts.mockResolvedValue(undefined);

    AuditService.log.mockResolvedValue(undefined);

    TokenService.generateAccessToken.mockReturnValue('mock-access-token-xyz');
    TokenService.generateRefreshToken.mockReturnValue('mock-refresh-token-abc');
    TokenService.verifyRefreshToken.mockReturnValue({ sub: mockUser.uuid });
    TokenService.storeRefreshToken.mockResolvedValue({});
    TokenService.validateAndLoadRefreshToken.mockResolvedValue({
      payload: { sub: mockUser.uuid },
      dbRecord: { revoked_at: null },
    });
    TokenService.revokeToken.mockResolvedValue(true);
  });

  describe('login(email, password)', () => {
    it('should return tokens on successful login', async () => {
      const result = await AuthService.login('test@example.com', 'correctpassword');

      expect(result).toEqual({
        access_token: 'mock-access-token-xyz',
        refresh_token: 'mock-refresh-token-abc',
        token_type: 'Bearer',
        expires_in: 900,
      });

      expect(PasswordService.verify).toHaveBeenCalledWith(
        'correctpassword',
        mockSecurity.password_hash,
      );

      expect(LockoutService.resetAttempts).toHaveBeenCalled();
      expect(AuditService.log).toHaveBeenCalledWith('LOGIN_SUCCESS', {
        user: mockUser.uuid,
      });

      // Refresh token should be stored in DB
      expect(TokenService.storeRefreshToken).toHaveBeenCalledWith(
        mockUser.uuid,
        'mock-refresh-token-abc',
        expect.any(Object),
      );
    });

    it('should return 2FA challenge when two_factor_enabled', async () => {
      UserSecurity.findOne.mockResolvedValueOnce({
        ...createSecurity(),
        two_factor_enabled: true,
      });

      const result = await AuthService.login('test@example.com', 'correctpassword');

      expect(result).toEqual({
        requires_2fa: true,
        temp_token: 'mock-access-token-xyz',
      });

      expect(TokenService.storeRefreshToken).not.toHaveBeenCalled();
    });

    it('should throw unauthorized when user not found', async () => {
      User.findOne.mockResolvedValueOnce(null);

      await expect(AuthService.login('test@example.com', 'pass')).rejects.toMatchObject({
        message: 'Invalid credentials',
        statusCode: 401,
      });

      expect(PasswordService.verify).not.toHaveBeenCalled();
    });

    it('should throw forbidden when account is inactive', async () => {
      User.findOne.mockResolvedValueOnce({ ...mockUser, status: 'inactive' });

      await expect(AuthService.login('test@example.com', 'pass')).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it('should throw when security profile is missing', async () => {
      UserSecurity.findOne.mockResolvedValueOnce(null);

      await expect(AuthService.login('test@example.com', 'pass')).rejects.toMatchObject({
        message: 'Security profile missing',
        statusCode: 500,
      });
    });

    it('should throw forbidden when account is locked', async () => {
      const future = new Date(Date.now() + 3600000);

      UserSecurity.findOne.mockResolvedValueOnce({
        ...createSecurity(),
        two_factor_enabled: false,
        lockout_until: future,
      });

      await expect(AuthService.login('test@example.com', 'pass')).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(PasswordService.verify).not.toHaveBeenCalled();
    });

    it('should record failed attempt + throw unauthorized on wrong password', async () => {
      PasswordService.verify.mockResolvedValueOnce(false);

      await expect(AuthService.login('test@example.com', 'wrongpass')).rejects.toMatchObject({
        message: 'Invalid credentials',
        statusCode: 401,
      });

      expect(LockoutService.recordFailedAttempt).toHaveBeenCalled();
      expect(AuditService.log).toHaveBeenCalledWith('LOGIN_FAILED', {
        user: mockUser.uuid,
      });
    });

    it('should reset lockout on successful login even if previous attempts existed', async () => {
      UserSecurity.findOne.mockResolvedValueOnce({
        ...createSecurity(),
        failed_login_count: 4,
        two_factor_enabled: false,
      });

      await AuthService.login('test@example.com', 'correctpassword');

      expect(LockoutService.resetAttempts).toHaveBeenCalled();
    });
  });

  describe('refresh(refreshToken)', () => {
    it('should return new token pair for valid refresh token', async () => {
      const result = await AuthService.refresh('valid-refresh-token');

      expect(TokenService.validateAndLoadRefreshToken).toHaveBeenCalledWith('valid-refresh-token');
      expect(User.findByPk).toHaveBeenCalledWith(
        mockUser.uuid,
        expect.objectContaining({
          include: expect.arrayContaining([expect.objectContaining({ as: 'userRoles' })]),
        }),
      );
      expect(TokenService.revokeToken).toHaveBeenCalled();
      expect(result.access_token).toBe('mock-access-token-xyz');
      expect(result.refresh_token).toBe('mock-refresh-token-abc');
    });

    it('should throw unauthorized when refresh token validation fails', async () => {
      TokenService.validateAndLoadRefreshToken.mockRejectedValueOnce(
        new Error('Refresh token revoked or not found'),
      );

      await expect(AuthService.refresh('bad-token')).rejects.toMatchObject({
        message: 'Invalid or expired refresh token',
        statusCode: 401,
      });
    });

    it('should refuse a token that was used a moment ago', async () => {
      TokenService.revokeToken.mockResolvedValueOnce(false);
      await expect(AuthService.refresh('token')).rejects.toMatchObject({ statusCode: 401 });
    });

    it('should throw unauthorized when user not found', async () => {
      User.findByPk.mockResolvedValueOnce(null);

      await expect(AuthService.refresh('token')).rejects.toMatchObject({
        statusCode: 401,
      });
    });

    it('should throw unauthorized when user inactive', async () => {
      User.findByPk.mockResolvedValueOnce({ ...mockUser, status: 'inactive' });

      await expect(AuthService.refresh('token')).rejects.toMatchObject({
        statusCode: 401,
      });
    });
  });

  describe('logout(userUuid, refreshToken)', () => {
    it('should revoke token and update last_logout_at', async () => {
      const result = await AuthService.logout(mockUser.uuid, 'some-refresh-token');
      expect(result.message).toBe('Logged out successfully');
      expect(mockSecurity.update).toHaveBeenCalledWith({ last_logout_at: expect.any(Date) });
    });

    it('should still succeed even if refresh token is already invalid', async () => {
      TokenService.validateAndLoadRefreshToken.mockRejectedValueOnce(new Error('revoked'));
      const result = await AuthService.logout(mockUser.uuid, 'expired-token');
      expect(result.message).toBe('Logged out successfully');
    });
  });
});
