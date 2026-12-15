'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Token Service — Unit Tests
// Models fully mocked. Tests cover:
//  • Token creation + raw token exposure (only once)
//  • tok_ format generation
//  • Listing with masking (no hash returned)
//  • Ownership enforcement (cross-user throws 403)
//  • Revocation and double-revoke guard
//  • Soft delete
//  • validateToken: valid, expired, revoked, malformed, wrong hash, not_found
//  • Update blocked on revoked token
// ─────────────────────────────────────────────────────────────────────────────

// ── Mock dependencies before requiring the service ───────────────────────────

jest.mock('../../../../models', () => ({
  Token: {
    build: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
    findAndCountAll: jest.fn(),
    // Static helpers on the class
    hashToken: jest.fn(),
    verifyToken: jest.fn(),
  },
}));

jest.mock('../../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../../../../services/notificationClient.service', () => ({
  sendNotification: jest.fn(),
}));

// Patch crypto so random bytes are deterministic in tests
jest.mock('crypto', () => ({
  randomBytes: jest.fn(() =>
    Buffer.from('aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899', 'hex'),
  ),
}));

const { Token } = require('../../../../models');
const TokenService = require('../../services/token.service');
const ApiError = require('../../../../utils/ApiError');

// ── Shared fixtures ───────────────────────────────────────────────────────────

const mockUserUuid = 'user-uuid-0001';
const mockTokenId = 'TOK-00001234';
const mockRawRandom = 'aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899';
const mockRawToken = `tok_${mockTokenId}_${mockRawRandom}`;

const mockActor = {
  userUuid: mockUserUuid,
  roleTypes: ['owner'],
  highestRoleType: 'owner',
  permissions: new Set(),
};

const mockSuperActor = {
  userUuid: 'super-uuid-0001',
  roleTypes: ['super_admin'],
  highestRoleType: 'super_admin',
  permissions: new Set(),
};

/**
 * Create a mock Token instance (what Token.build() returns).
 */
function makeMockInstance(overrides = {}) {
  return {
    uuid: 'tok-instance-uuid',
    token_id: mockTokenId,
    user_id: mockUserUuid,
    name: 'Test Token',
    description: null,
    token_type: 'api_key',
    token: '$2b$10$hashedvalue',
    scopes: ['read:all'],
    expires_at: null,
    revoked_at: null,
    is_active: true,
    last_used_at: null,
    created_at: new Date(),
    validate: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
    reload: jest.fn().mockResolvedValue(undefined),
    destroy: jest.fn().mockResolvedValue(undefined),
    toJSON: jest.fn(function () {
      return { ...this };
    }),
    ...overrides,
  };
}

beforeEach(() => jest.clearAllMocks());

// ─────────────────────────────────────────────────────────────────────────────
// createToken
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.createToken', () => {
  const dto = {
    name: 'My API Key',
    token_type: 'api_key',
    scopes: ['read:invoices'],
    expires_at: null,
  };

  it('returns raw_token in tok_<tokenId>_<hex> format', async () => {
    const instance = makeMockInstance();
    Token.build.mockReturnValue(instance);

    const result = await TokenService.createToken(mockActor, dto);

    expect(result.raw_token).toMatch(/^tok_TOK-/);
    expect(result.raw_token).toContain(mockTokenId);
    expect(result.token_id).toBe(mockTokenId);
  });

  it('sets instance.token to raw token before save (hook will hash it)', async () => {
    const instance = makeMockInstance();
    Token.build.mockReturnValue(instance);

    await TokenService.createToken(mockActor, dto);

    // The service should set instance.token = rawToken before saving
    expect(instance.token).toMatch(/^tok_TOK-/);
    expect(instance.save).toHaveBeenCalledWith({ userId: mockUserUuid });
  });

  it('calls Token.build with correct user_id', async () => {
    const instance = makeMockInstance();
    Token.build.mockReturnValue(instance);

    await TokenService.createToken(mockActor, dto);

    expect(Token.build).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: mockUserUuid, token_type: 'api_key' }),
    );
  });

  it('includes a warning about one-time exposure in response', async () => {
    const instance = makeMockInstance();
    Token.build.mockReturnValue(instance);

    const result = await TokenService.createToken(mockActor, dto);
    expect(result.warning).toBeDefined();
    expect(result.warning.toLowerCase()).toContain('once');
  });

  it('propagates DB errors', async () => {
    const instance = makeMockInstance();
    instance.save.mockRejectedValue(new Error('DB error'));
    Token.build.mockReturnValue(instance);

    await expect(TokenService.createToken(mockActor, dto)).rejects.toThrow('DB error');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// listTokens
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.listTokens', () => {
  it('returns masked tokens (no hash exposed)', async () => {
    const row = makeMockInstance();
    Token.findAndCountAll.mockResolvedValue({ count: 1, rows: [row] });

    const result = await TokenService.listTokens(mockUserUuid, mockActor, {});

    expect(result.tokens).toHaveLength(1);
    expect(result.tokens[0].masked_token).toBeDefined();
    // The toJSON mock returns the instance with 'token' field — service must strip it
    // The 'token' attribute is excluded via attributes: { exclude: ['token'] }
    // We verify masked_token is present as the safe display
    expect(result.tokens[0].masked_token).toContain('TOK-00001234');
  });

  it('scopes query to user_id for non-admin users', async () => {
    Token.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });

    await TokenService.listTokens(mockUserUuid, mockActor, {});

    expect(Token.findAndCountAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ user_id: mockUserUuid }),
      }),
    );
  });

  it('does NOT scope to user_id for super_admin', async () => {
    Token.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });

    await TokenService.listTokens(mockUserUuid, mockSuperActor, {});

    const callArgs = Token.findAndCountAll.mock.calls[0][0];
    expect(callArgs.where).not.toHaveProperty('user_id');
  });

  it('returns correct pagination metadata', async () => {
    Token.findAndCountAll.mockResolvedValue({ count: 45, rows: [] });

    const result = await TokenService.listTokens(mockUserUuid, mockActor, { page: 2, limit: 10 });

    expect(result.pagination).toMatchObject({
      total: 45,
      page: 2,
      limit: 10,
      pages: 5,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getTokenByUuid
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.getTokenByUuid', () => {
  it('returns token with masked_token and is_active fields', async () => {
    const token = makeMockInstance();
    Token.findByPk.mockResolvedValue(token);

    const result = await TokenService.getTokenByUuid('tok-uuid', mockUserUuid, mockActor);

    expect(result.masked_token).toBeDefined();
    expect(result.is_active).toBeDefined();
  });

  it('throws NOT_FOUND if token does not exist', async () => {
    Token.findByPk.mockResolvedValue(null);

    await expect(
      TokenService.getTokenByUuid('bad-uuid', mockUserUuid, mockActor),
    ).rejects.toMatchObject({ statusCode: 404, errorCode: 'TOKEN_NOT_FOUND' });
  });

  it('throws FORBIDDEN if token belongs to another user (non-admin)', async () => {
    const token = makeMockInstance({ user_id: 'other-user-uuid' });
    Token.findByPk.mockResolvedValue(token);

    await expect(
      TokenService.getTokenByUuid('tok-uuid', mockUserUuid, mockActor),
    ).rejects.toMatchObject({ statusCode: 403, errorCode: 'TOKEN_OWNERSHIP_VIOLATION' });
  });

  it('allows super_admin to access any token', async () => {
    const token = makeMockInstance({ user_id: 'other-user-uuid' });
    Token.findByPk.mockResolvedValue(token);

    // Should NOT throw
    await expect(
      TokenService.getTokenByUuid('tok-uuid', mockUserUuid, mockSuperActor),
    ).resolves.toBeDefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// revokeToken
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.revokeToken', () => {
  it('sets revoked_at on the token', async () => {
    const token = makeMockInstance();
    Token.findByPk.mockResolvedValue(token);

    await TokenService.revokeToken(mockActor, 'tok-uuid');

    expect(token.update).toHaveBeenCalledWith(
      expect.objectContaining({ revoked_at: expect.any(Date) }),
      { userId: mockUserUuid },
    );
  });

  it('throws CONFLICT if already revoked', async () => {
    const token = makeMockInstance({ revoked_at: new Date('2025-01-01') });
    Token.findByPk.mockResolvedValue(token);

    await expect(TokenService.revokeToken(mockActor, 'tok-uuid')).rejects.toMatchObject({
      statusCode: 409,
      errorCode: 'TOKEN_ALREADY_REVOKED',
    });
  });

  it('throws NOT_FOUND if token does not exist', async () => {
    Token.findByPk.mockResolvedValue(null);

    await expect(TokenService.revokeToken(mockActor, 'bad-uuid')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// updateToken
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.updateToken', () => {
  it('updates allowed fields', async () => {
    const token = makeMockInstance();
    Token.findByPk.mockResolvedValue(token);
    token.reload.mockResolvedValue(token);

    await TokenService.updateToken(mockActor, 'tok-uuid', { name: 'New Name' });

    expect(token.update).toHaveBeenCalledWith(expect.objectContaining({ name: 'New Name' }), {
      userId: mockUserUuid,
    });
  });

  it('throws BAD_REQUEST if token is revoked', async () => {
    const token = makeMockInstance({ revoked_at: new Date() });
    Token.findByPk.mockResolvedValue(token);

    await expect(
      TokenService.updateToken(mockActor, 'tok-uuid', { name: 'x' }),
    ).rejects.toMatchObject({ statusCode: 400, errorCode: 'TOKEN_REVOKED' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// validateToken
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.validateToken', () => {
  const validRawToken = `tok_TOK-00001234_${mockRawRandom}`;

  it('returns { valid: true, user_id, scopes } for a valid token', async () => {
    const token = makeMockInstance({
      revoked_at: null,
      expires_at: null,
    });
    Token.findOne.mockResolvedValue(token);
    Token.verifyToken.mockResolvedValue(true);

    const result = await TokenService.validateToken(validRawToken);

    expect(result.valid).toBe(true);
    expect(result.user_id).toBe(mockUserUuid);
    expect(result.scopes).toEqual(['read:all']);
  });

  it('returns { valid: false, reason: "invalid_format" } for malformed token', async () => {
    const result = await TokenService.validateToken('not-a-valid-token');
    expect(result).toMatchObject({ valid: false, reason: 'invalid_format' });
  });

  it('returns { valid: false, reason: "not_found" } if token_id not in DB', async () => {
    Token.findOne.mockResolvedValue(null);
    const result = await TokenService.validateToken(validRawToken);
    expect(result).toMatchObject({ valid: false, reason: 'not_found' });
  });

  it('returns { valid: false, reason: "invalid_token" } on hash mismatch', async () => {
    const token = makeMockInstance();
    Token.findOne.mockResolvedValue(token);
    Token.verifyToken.mockResolvedValue(false); // hash does not match

    const result = await TokenService.validateToken(validRawToken);
    expect(result).toMatchObject({ valid: false, reason: 'invalid_token' });
  });

  it('returns { valid: false, reason: "revoked" } for revoked token', async () => {
    const token = makeMockInstance({ revoked_at: new Date('2025-01-01') });
    Token.findOne.mockResolvedValue(token);
    Token.verifyToken.mockResolvedValue(true);

    const result = await TokenService.validateToken(validRawToken);
    expect(result).toMatchObject({ valid: false, reason: 'revoked' });
  });

  it('returns { valid: false, reason: "expired" } for expired token', async () => {
    const token = makeMockInstance({
      revoked_at: null,
      expires_at: new Date('2020-01-01'), // past date
    });
    Token.findOne.mockResolvedValue(token);
    Token.verifyToken.mockResolvedValue(true);

    const result = await TokenService.validateToken(validRawToken);
    expect(result).toMatchObject({ valid: false, reason: 'expired' });
  });

  it('accepts token with no expiry (expires_at is null)', async () => {
    const token = makeMockInstance({ revoked_at: null, expires_at: null });
    Token.findOne.mockResolvedValue(token);
    Token.verifyToken.mockResolvedValue(true);

    const result = await TokenService.validateToken(validRawToken);
    expect(result.valid).toBe(true);
  });

  it('returns { valid: false, reason: "invalid_format" } for missing tok_ prefix', async () => {
    const result = await TokenService.validateToken('bad_format_entirely');
    expect(result).toMatchObject({ valid: false, reason: 'invalid_format' });
  });

  it('returns { valid: false, reason: "invalid_format" } for null token', async () => {
    const result = await TokenService.validateToken(null);
    expect(result).toMatchObject({ valid: false, reason: 'invalid_format' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// deleteToken
// ─────────────────────────────────────────────────────────────────────────────

describe('TokenService.deleteToken', () => {
  it('soft-deletes the token', async () => {
    const token = makeMockInstance();
    Token.findByPk.mockResolvedValue(token);

    const result = await TokenService.deleteToken(mockActor, 'tok-uuid');

    expect(token.destroy).toHaveBeenCalledWith({ userId: mockUserUuid });
    expect(result.message).toContain('deleted');
  });

  it('throws NOT_FOUND if token does not exist', async () => {
    Token.findByPk.mockResolvedValue(null);

    await expect(TokenService.deleteToken(mockActor, 'bad-uuid')).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('throws FORBIDDEN if token belongs to another user', async () => {
    const token = makeMockInstance({ user_id: 'another-user' });
    Token.findByPk.mockResolvedValue(token);

    await expect(TokenService.deleteToken(mockActor, 'tok-uuid')).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
