const migration = require('../../../../database/migrations/20261218100000-encrypt-two-factor-secrets');
const { open, isEncrypted, fingerprint } = require('../../../../utils/secretBox');

function fakeDb(rows) {
  const updates = [];
  const query = jest.fn(async (sql, opts) => {
    if (sql.trim().startsWith('SELECT')) return [rows];
    updates.push(opts.replacements);
    return [[]];
  });
  return { updates, qi: { sequelize: { query, transaction: async (fn) => fn('t') } } };
}

describe('Migration: encrypt two-factor secrets', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = 'ab'.repeat(32);
  });

  it('encrypts readable secrets and replaces codes by fingerprints', async () => {
    const { qi, updates } = fakeDb([{ uuid: 's1', user_uuid: 'u1', two_factor_secret: 'JBSWY3DPEHPK3PXP', two_factor_recovery_codes: ['AAAA-BBBB'] }]);
    await migration.up(qi);
    expect(updates).toHaveLength(1);
    expect(isEncrypted(updates[0].secret)).toBe(true);
    expect(open(updates[0].secret, '2fa', 'u1')).toBe('JBSWY3DPEHPK3PXP');
    expect(JSON.parse(updates[0].codes)).toEqual([fingerprint('AAAA-BBBB')]);
  });

  it('leaves converted rows alone and needs no key when nothing is to do', async () => {
    process.env.ENCRYPTION_KEY = '';
    const { qi, updates } = fakeDb([{ uuid: 's1', user_uuid: 'u1', two_factor_secret: 'enc1:xyz', two_factor_recovery_codes: [fingerprint('A')] }]);
    await migration.up(qi);
    expect(updates).toHaveLength(0);
  });

  it('stops without a key when there are secrets to encrypt', async () => {
    process.env.ENCRYPTION_KEY = '';
    const { qi } = fakeDb([{ uuid: 's1', user_uuid: 'u1', two_factor_secret: 'JBSWY3DPEHPK3PXP', two_factor_recovery_codes: null }]);
    await expect(migration.up(qi)).rejects.toThrow(/ENCRYPTION_KEY/);
  });
});
