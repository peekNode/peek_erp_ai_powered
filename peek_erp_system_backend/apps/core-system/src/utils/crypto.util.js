const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
// const AUTH_TAG_LENGTH = 16;

class CryptoUtil {
  // Generate secure random token
  static generateRandomToken(length = 64) {
    return crypto.randomBytes(length).toString('hex');
  }

  // SHA256 Hash
  static hashSHA256(value) {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  // HMAC SHA256 (for signing)
  static hmacSHA256(value, secret) {
    return crypto.createHmac('sha256', secret).update(value).digest('hex');
  }

  // Constant-time comparison (prevents timing attacks)
  static safeCompare(a, b) {
    const bufferA = Buffer.from(a);
    const bufferB = Buffer.from(b);

    if (bufferA.length !== bufferB.length) {
      return false;
    }

    return crypto.timingSafeEqual(bufferA, bufferB);
  }

  // AES-256-GCM Encrypt
  static encrypt(text, secretKey) {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(secretKey, 'hex'), iv);

    const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);

    const authTag = cipher.getAuthTag();

    return {
      iv: iv.toString('hex'),
      content: encrypted.toString('hex'),
      tag: authTag.toString('hex'),
    };
  }

  // AES-256-GCM Decrypt
  static decrypt(encryptedData, secretKey) {
    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      Buffer.from(secretKey, 'hex'),
      Buffer.from(encryptedData.iv, 'hex'),
    );

    decipher.setAuthTag(Buffer.from(encryptedData.tag, 'hex'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedData.content, 'hex')),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }

  // Generate secure 256-bit key (store in ENV)
  static generateSecretKey() {
    return crypto.randomBytes(32).toString('hex');
  }
}

module.exports = CryptoUtil;
