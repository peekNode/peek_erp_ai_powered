jest.mock('../../../../models', () => ({ Token: { findOne: jest.fn(), update: jest.fn() } }));
jest.mock('../../../../config/env', () => ({ JWT_SECRET: 'a', JWT_REFRESH_SECRET: 'b' }));

const jwt = require('jsonwebtoken');
const { Token } = require('../../../../models');
const TokenService = require('../../services/token.service');

const DAY = 86400;
const user = { uuid: 'user-1' };
const read = (token) => jwt.decode(token);

describe('refresh tokens', () => {
  it('lasts 7 days, or 30 days with "remember me"', () => {
    const plain = read(TokenService.generateRefreshToken(user));
    const remembered = read(TokenService.generateRefreshToken(user, { remember: true }));
    expect(plain.exp - plain.iat).toBe(7 * DAY);
    expect(plain.remember).toBeUndefined();
    expect(remembered.exp - remembered.iat).toBe(30 * DAY);
    expect(remembered.remember).toBe(true);
  });

  it('keeps the first end when a remembered login is renewed', () => {
    const exp = Math.floor(Date.now() / 1000) + 3 * DAY;
    expect(read(TokenService.generateRefreshToken(user, { remember: true, exp })).exp).toBe(exp);
  });

  it('looks for exactly this login, not for any login of the user', async () => {
    const first = TokenService.generateRefreshToken(user);
    const second = TokenService.generateRefreshToken(user);
    expect(read(first).jti).not.toBe(read(second).jti);
    Token.findOne.mockResolvedValue(null);
    await expect(TokenService.validateAndLoadRefreshToken(first)).rejects.toThrow();
    expect(Token.findOne.mock.calls[0][0].where).toMatchObject({
      uuid: read(first).jti,
      user_id: 'user-1',
      revoked_at: null,
    });
  });

  it('refuses tokens from before, which have no id', async () => {
    const old = jwt.sign({ sub: 'user-1', type: 'refresh' }, 'b', { expiresIn: '7d' });
    await expect(TokenService.validateAndLoadRefreshToken(old)).rejects.toThrow();
  });
});
