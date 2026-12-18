'use strict';

/**
 * Two-factor secrets were stored readable and recovery codes as plain text. Encrypts the secrets
 * with ENCRYPTION_KEY and keeps only a fingerprint of each recovery code. Rows that are already
 * converted are left alone, so the migration can run on any database.
 */

const { seal, isEncrypted, canEncrypt, fingerprint } = require('../../utils/secretBox');

module.exports = {
  async up(queryInterface) {
    const [rows] = await queryInterface.sequelize.query(
      `SELECT uuid, user_uuid, two_factor_secret, two_factor_recovery_codes FROM user_security
        WHERE two_factor_secret IS NOT NULL OR two_factor_recovery_codes IS NOT NULL`,
    );
    const open = rows.filter(
      (r) =>
        (r.two_factor_secret && !isEncrypted(r.two_factor_secret)) ||
        (r.two_factor_recovery_codes || []).some((c) => !String(c).startsWith('sha256:')),
    );
    if (!open.length) return;
    if (!canEncrypt()) {
      throw new Error(`${open.length} two-factor secrets need ENCRYPTION_KEY for core-system`);
    }
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const r of open) {
        const secret =
          r.two_factor_secret && !isEncrypted(r.two_factor_secret)
            ? seal(r.two_factor_secret, '2fa', r.user_uuid)
            : r.two_factor_secret;
        const codes = r.two_factor_recovery_codes
          ? r.two_factor_recovery_codes.map((c) => (String(c).startsWith('sha256:') ? c : fingerprint(c)))
          : null;
        await queryInterface.sequelize.query(
          `UPDATE user_security SET two_factor_secret = :secret, two_factor_recovery_codes = :codes::json,
                  updated_at = now() WHERE uuid = :uuid`,
          { transaction, replacements: { uuid: r.uuid, secret, codes: codes ? JSON.stringify(codes) : null } },
        );
      }
    });
  },

  async down() {
    // Encrypted secrets are not turned back into readable ones
  },
};
