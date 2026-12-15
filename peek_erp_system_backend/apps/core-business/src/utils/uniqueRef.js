const crypto = require('crypto');

/**
 * Short unique reference for ledger rows (max 30 chars), e.g. SAL-MB2K9X1C-4F7A21.
 *
 * transaction_code / history_code have a UNIQUE constraint. The previous scheme
 * (last 8 digits of Date.now()) repeats every ~27.7 hours and collided for two
 * payments in the same millisecond, which rolled the whole sale back.
 */
function uniqueRef(prefix) {
  const time = Date.now().toString(36).toUpperCase();
  return `${prefix}-${time}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

module.exports = { uniqueRef };
