const speakeasy = require('speakeasy');

jest.mock('../../../../models', () => ({ UserSecurity: { findOne: jest.fn() }, User: { findByPk: jest.fn() } }));
jest.mock('../../services/audit.service', () => ({ log: jest.fn() }));
jest.mock('../../services/token.service', () => ({}));
jest.mock('../../../subscription/services/subscriptionAccess.service', () => ({}));
jest.mock('qrcode', () => ({ toDataURL: jest.fn().mockResolvedValue('data:image/png;base64,') }));

const { UserSecurity, User } = require('../../../../models');
const TwoFactorService = require('../../services/two-factor.service');
const { seal, open, isEncrypted, fingerprint } = require('../../../../utils/secretBox');

const KEY = 'ab'.repeat(32);

function row(values) {
  const r = { user_uuid: 'u1', two_factor_enabled: false, ...values };
  r.update = jest.fn(async (v) => Object.assign(r, v));
  return r;
}

describe('Two-factor login', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.ENCRYPTION_KEY = KEY;
    User.findByPk.mockResolvedValue({ email: 'owner@example.com' });
  });

  it('stores the secret encrypted, not readable', async () => {
    const r = row({});
    UserSecurity.findOne.mockResolvedValue(r);
    const { secret } = await TwoFactorService.enable('u1');
    expect(isEncrypted(r.two_factor_secret)).toBe(true);
    expect(r.two_factor_secret).not.toContain(secret);
    expect(open(r.two_factor_secret, '2fa', 'u1')).toBe(secret);
  });

  it('cannot be read for another user or with another key', () => {
    const stored = seal('JBSWY3DPEHPK3PXP', '2fa', 'u1');
    expect(() => open(stored, '2fa', 'u2')).toThrow();
    process.env.ENCRYPTION_KEY = 'cd'.repeat(32);
    expect(() => open(stored, '2fa', 'u1')).toThrow();
  });

  it('refuses to start without an encryption key', async () => {
    process.env.ENCRYPTION_KEY = '';
    UserSecurity.findOne.mockResolvedValue(row({}));
    await expect(TwoFactorService.enable('u1')).rejects.toMatchObject({ statusCode: 500 });
  });

  it('keeps only fingerprints of the recovery codes', async () => {
    const secret = speakeasy.generateSecret().base32;
    const r = row({ two_factor_secret: seal(secret, '2fa', 'u1') });
    UserSecurity.findOne.mockResolvedValue(r);
    const { recovery_codes: codes } = await TwoFactorService.verifyAndActivate(
      'u1',
      speakeasy.totp({ secret, encoding: 'base32' }),
    );
    expect(codes).toHaveLength(8);
    codes.forEach((c) => expect(c).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/));
    expect(new Set(codes).size).toBe(8);
    expect(r.two_factor_recovery_codes).toEqual(codes.map(fingerprint));
  });

  it('accepts a recovery code once', async () => {
    const r = row({ two_factor_enabled: true, two_factor_secret: seal('JBSWY3DPEHPK3PXP', '2fa', 'u1'), two_factor_recovery_codes: [fingerprint('AAAA-BBBB')] });
    UserSecurity.findOne.mockResolvedValue(r);
    await expect(TwoFactorService.verifyLoginCode('u1', 'AAAA-BBBB')).resolves.toBe(true);
    expect(r.two_factor_recovery_codes).toEqual([]);
    await expect(TwoFactorService.verifyLoginCode('u1', 'AAAA-BBBB')).rejects.toMatchObject({ errorCode: 'INVALID_2FA_CODE' });
  });

  it('still reads secrets and codes stored before the change', async () => {
    const secret = speakeasy.generateSecret().base32;
    const r = row({ two_factor_enabled: true, two_factor_secret: secret, two_factor_recovery_codes: ['OLD1-CODE'] });
    UserSecurity.findOne.mockResolvedValue(r);
    await expect(TwoFactorService.verifyLoginCode('u1', speakeasy.totp({ secret, encoding: 'base32' }))).resolves.toBe(true);
    await expect(TwoFactorService.verifyLoginCode('u1', 'OLD1-CODE')).resolves.toBe(true);
  });
});
