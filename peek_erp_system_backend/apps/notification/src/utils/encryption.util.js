const crypto = require('crypto');

const ALGORITHM = 'aes-256-cbc';
// Ensure key is 32 bytes
const ENCRYPTION_KEY = Buffer.from(
  process.env.ENCRYPTION_KEY || 'fb5fc06b72f10b5c164741639d48b792e3d36bafc903cbcdc8c24fedc2a823b1',
  'hex',
);
const IV_LENGTH = 16;

const encrypt = (text) => {
  if (!text) return text;
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    // Format: iv:encrypted_data
    return iv.toString('hex') + ':' + encrypted.toString('hex');
  } catch (error) {
    console.error('Encryption parsing failed:', error);
    return text;
  }
};

const decrypt = (text) => {
  if (!text || typeof text !== 'string') return text;

  const textParts = text.split(':');
  // If not encrypted, return original text
  if (textParts.length !== 2) return text;

  try {
    const iv = Buffer.from(textParts.shift(), 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY), iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
  } catch (error) {
    console.error('Decryption parsing failed:', error);
    return text;
  }
};

module.exports = {
  encrypt,
  decrypt,
};
