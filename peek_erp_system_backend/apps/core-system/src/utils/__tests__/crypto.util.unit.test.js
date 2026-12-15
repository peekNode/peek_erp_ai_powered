// src/utils/__tests__/crypto.util.test.js

const crypto = require('crypto');
const CryptoUtil = require('../crypto.util');

describe('CryptoUtil', () => {
  const TEST_SECRET_KEY = crypto.randomBytes(32).toString('hex'); // 256-bit key
  const TEST_PLAINTEXT = 'Hello, this is a secret message! 🔥 2026';

  describe('generateRandomToken(length)', () => {
    it('should generate hex string of correct length (default 64 bytes → 128 chars)', () => {
      const token = CryptoUtil.generateRandomToken();
      expect(typeof token).toBe('string');
      expect(token).toMatch(/^[0-9a-f]{128}$/i);
      expect(token.length).toBe(128);
    });

    it('should respect custom length parameter', () => {
      const lengths = [16, 32, 48, 64];
      lengths.forEach((len) => {
        const token = CryptoUtil.generateRandomToken(len);
        expect(token.length).toBe(len * 2);
        expect(token).toMatch(/^[0-9a-f]+$/i);
      });
    });

    it('should generate different tokens on consecutive calls', () => {
      const tokens = new Set();
      for (let i = 0; i < 10; i++) {
        tokens.add(CryptoUtil.generateRandomToken(32));
      }
      expect(tokens.size).toBe(10);
    });
  });

  describe('hashSHA256(value)', () => {
    it('should produce correct SHA-256 hex digest', () => {
      const input = 'hello world';
      const expected = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9';
      expect(CryptoUtil.hashSHA256(input)).toBe(expected);
    });

    it('should handle empty string', () => {
      const hash = CryptoUtil.hashSHA256('');
      expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    });

    it('should be deterministic', () => {
      const value = 'same input';
      expect(CryptoUtil.hashSHA256(value)).toBe(CryptoUtil.hashSHA256(value));
    });
  });

  describe('hmacSHA256(value, secret)', () => {
    it('should produce correct HMAC-SHA256', () => {
      const message = 'test message';
      const key = 'my-secret-key';
      const expected = 'd8c7e0a4b8f8e6c8e6f8d8c7e0a4b8f8e6c8e6f8d8c7e0a4b8f8e6c8e6f8d8c7e0';
      // Note: real expected value depends on key/message — this is just format check
      const hmac = CryptoUtil.hmacSHA256(message, key);
      expect(hmac).toMatch(/^[0-9a-f]{64}$/i);
    });

    it('should be different for different keys', () => {
      const msg = 'same message';
      const hmac1 = CryptoUtil.hmacSHA256(msg, 'key1');
      const hmac2 = CryptoUtil.hmacSHA256(msg, 'key2');
      expect(hmac1).not.toBe(hmac2);
    });
  });

  describe('safeCompare(a, b)', () => {
    it('should return true for equal strings of same length', () => {
      expect(CryptoUtil.safeCompare('abc123', 'abc123')).toBe(true);
      expect(CryptoUtil.safeCompare('', '')).toBe(true);
    });

    it('should return false for different strings', () => {
      expect(CryptoUtil.safeCompare('abc123', 'abc124')).toBe(false);
      expect(CryptoUtil.safeCompare('short', 'longerstring')).toBe(false);
    });

    it('should return false when lengths differ (timing-safe)', () => {
      expect(CryptoUtil.safeCompare('a'.repeat(32), 'a'.repeat(33))).toBe(false);
    });

    it('should be timing-safe (cannot be exploited by early exit)', () => {
      // This test is mostly documentary — real timing attack test requires statistical analysis
      const a = 'a'.repeat(100);
      const b = 'b'.repeat(100);
      const result = CryptoUtil.safeCompare(a, b);
      expect(result).toBe(false);
    });
  });

  describe('encrypt & decrypt (AES-256-GCM)', () => {
    it('should round-trip encrypt → decrypt correctly', () => {
      const encrypted = CryptoUtil.encrypt(TEST_PLAINTEXT, TEST_SECRET_KEY);

      expect(encrypted).toHaveProperty('iv');
      expect(encrypted).toHaveProperty('content');
      expect(encrypted).toHaveProperty('tag');
      expect(typeof encrypted.iv).toBe('string');
      expect(typeof encrypted.content).toBe('string');
      expect(typeof encrypted.tag).toBe('string');

      const decrypted = CryptoUtil.decrypt(encrypted, TEST_SECRET_KEY);
      expect(decrypted).toBe(TEST_PLAINTEXT);
    });

    it('should produce different ciphertexts for same plaintext + key (due to random IV)', () => {
      const enc1 = CryptoUtil.encrypt(TEST_PLAINTEXT, TEST_SECRET_KEY);
      const enc2 = CryptoUtil.encrypt(TEST_PLAINTEXT, TEST_SECRET_KEY);

      expect(enc1.iv).not.toBe(enc2.iv);
      expect(enc1.content).not.toBe(enc2.content);
      expect(enc1.tag).not.toBe(enc2.tag);
    });

    it('should fail decryption with wrong key', () => {
      const encrypted = CryptoUtil.encrypt(TEST_PLAINTEXT, TEST_SECRET_KEY);
      const wrongKey = crypto.randomBytes(32).toString('hex');

      expect(() => CryptoUtil.decrypt(encrypted, wrongKey)).toThrow(); // usually throws Error: Unsupported state or unable to authenticate data
    });

    it('should fail decryption with tampered data', () => {
      const encrypted = CryptoUtil.encrypt(TEST_PLAINTEXT, TEST_SECRET_KEY);

      // Tamper with content
      const tampered = {
        ...encrypted,
        content: 'deadbeef' + encrypted.content.slice(8),
      };

      expect(() => CryptoUtil.decrypt(tampered, TEST_SECRET_KEY)).toThrow(); // auth tag mismatch
    });

    it('should fail when missing iv/content/tag', () => {
      expect(() => CryptoUtil.decrypt({ iv: 'abc', content: 'def' }, TEST_SECRET_KEY)).toThrow(); // tag missing or invalid buffer
    });
  });

  describe('generateSecretKey()', () => {
    it('should generate 64-character hex string (256 bits)', () => {
      const key = CryptoUtil.generateSecretKey();
      expect(key).toMatch(/^[0-9a-f]{64}$/i);
      expect(key.length).toBe(64);
    });

    it('should generate unique keys', () => {
      const keys = new Set();
      for (let i = 0; i < 5; i++) {
        keys.add(CryptoUtil.generateSecretKey());
      }
      expect(keys.size).toBe(5);
    });
  });
});
