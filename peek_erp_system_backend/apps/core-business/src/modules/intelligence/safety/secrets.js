'use strict';

/**
 * AI keys of a business are stored encrypted (AES-256-GCM). The business and provider are part
 * of the encryption, so a stored key is useless when copied to another row.
 */

const crypto = require('crypto');

const secret = () => (process.env.ENCRYPTION_KEY || '').trim();
const key = () => crypto.createHash('sha256').update(`peek-ai-keys:${secret()}`).digest();

const canEncrypt = () => secret().length >= 32;

function encrypt(text, owner) {
  if (!canEncrypt()) throw new Error('ENCRYPTION_KEY is not set');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

function decrypt(stored, owner) {
  const raw = Buffer.from(stored, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt, canEncrypt };
