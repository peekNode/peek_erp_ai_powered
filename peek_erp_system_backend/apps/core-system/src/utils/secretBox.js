'use strict';

/**
 * Secrets that must be readable again, such as the two-factor secret, are stored encrypted
 * (AES-256-GCM) with ENCRYPTION_KEY. The owner (a user id) is part of the encryption, so a value
 * copied to another row cannot be read. Values without the prefix are from before and still readable.
 */

const crypto = require('crypto');

const PREFIX = 'enc1:';
const secret = () => (process.env.ENCRYPTION_KEY || '').trim();
const keyFor = (purpose) => crypto.createHash('sha256').update(`peek-${purpose}:${secret()}`).digest();

const canEncrypt = () => secret().length >= 32;
const isEncrypted = (value) => typeof value === 'string' && value.startsWith(PREFIX);

function seal(text, purpose, owner) {
  if (!canEncrypt()) throw new Error('ENCRYPTION_KEY is not set');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(purpose), iv);
  cipher.setAAD(Buffer.from(String(owner)));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

function open(stored, purpose, owner) {
  if (stored == null || !isEncrypted(stored)) return stored;
  const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(purpose), raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(String(owner)));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

/** One-way fingerprint, for values that only need to be recognised, such as recovery codes */
const fingerprint = (value) =>
  `sha256:${crypto.createHash('sha256').update(String(value).trim().toUpperCase()).digest('hex')}`;

module.exports = { seal, open, canEncrypt, isEncrypted, fingerprint };
