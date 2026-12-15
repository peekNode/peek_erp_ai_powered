// src/modules/auth/__tests__/password.service.test.js

const bcrypt = require('bcrypt');
const PasswordService = require('../../services/password.service');
const PasswordPolicy = require('../../policies/password.policy');
const ApiError = require('../../../../utils/ApiError');

// ───────────────────────────────────────────────
// Mocks
// ───────────────────────────────────────────────

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.mock('../../policies/password.policy', () => ({
  validate: jest.fn(),
}));

describe('PasswordService', () => {
  const validPlainPassword = 'StrongP@ssw0rd2026';
  const validHash = '$2b$12$fakehashvaluehere1234567890abcdef';

  beforeEach(() => {
    jest.clearAllMocks();

    // Default happy-path mocks
    bcrypt.hash.mockResolvedValue(validHash);
    bcrypt.compare.mockResolvedValue(true);

    // Default policy validation → passes
    PasswordPolicy.validate.mockImplementation(() => true);
  });

  describe('hash(password)', () => {
    it('should call PasswordPolicy.validate before hashing', async () => {
      await PasswordService.hash(validPlainPassword);

      expect(PasswordPolicy.validate).toHaveBeenCalledTimes(1);
      expect(PasswordPolicy.validate).toHaveBeenCalledWith(validPlainPassword);
    });

    it('should call bcrypt.hash with saltRounds = 12', async () => {
      await PasswordService.hash(validPlainPassword);

      expect(bcrypt.hash).toHaveBeenCalledWith(validPlainPassword, 12);
      expect(bcrypt.hash).toHaveBeenCalledTimes(1);
    });

    it('should return the result of bcrypt.hash', async () => {
      const result = await PasswordService.hash(validPlainPassword);

      expect(result).toBe(validHash);
      expect(typeof result).toBe('string');
      expect(result).toMatch(/^\$2[aby]\$\d{2}\$/); // rough bcrypt hash format check
    });

    it('should propagate validation errors from PasswordPolicy', async () => {
      const validationError = new ApiError(400, 'Password too weak', 'WEAK_PASSWORD');

      PasswordPolicy.validate.mockImplementationOnce(() => {
        throw validationError;
      });

      const promise = PasswordService.hash('weak123');

      await expect(promise).rejects.toThrow(ApiError);

      await expect(promise).rejects.toMatchObject({
        message: 'Password too weak',
        statusCode: 400,
        errorCode: 'WEAK_PASSWORD',
      });

      expect(bcrypt.hash).not.toHaveBeenCalled();
    });

    it.each([
      ['', 'empty password'],
      [null, 'null password'],
      [undefined, 'undefined password'],
      [12345678, 'number instead of string'],
      [{}, 'object'],
    ])('should fail validation for invalid input: %s', async (invalidInput) => {
      PasswordPolicy.validate.mockImplementationOnce(() => {
        throw new ApiError(400, 'Invalid password', 'WEAK_PASSWORD');
      });

      await expect(PasswordService.hash(invalidInput)).rejects.toThrow(ApiError);

      expect(bcrypt.hash).not.toHaveBeenCalled();
    });
  });

  describe('verify(password, hash)', () => {
    it('should call bcrypt.compare with correct arguments', async () => {
      const result = await PasswordService.verify(validPlainPassword, validHash);

      expect(bcrypt.compare).toHaveBeenCalledWith(validPlainPassword, validHash);
      expect(bcrypt.compare).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    it('should return true when password matches hash', async () => {
      bcrypt.compare.mockResolvedValueOnce(true);

      const isValid = await PasswordService.verify(validPlainPassword, validHash);

      expect(isValid).toBe(true);
    });

    it('should return false when password does not match', async () => {
      bcrypt.compare.mockResolvedValueOnce(false);

      const isValid = await PasswordService.verify('WrongPass123!', validHash);

      expect(isValid).toBe(false);
    });

    it('should handle bcrypt errors gracefully (re-throw)', async () => {
      const bcryptError = new Error('bcrypt internal failure');
      bcrypt.compare.mockRejectedValueOnce(bcryptError);

      await expect(PasswordService.verify(validPlainPassword, validHash)).rejects.toThrow(
        'bcrypt internal failure',
      );
    });

    it.each([
      [null, validHash, 'null password'],
      [undefined, validHash, 'undefined password'],
      [validPlainPassword, null, 'null hash'],
      [validPlainPassword, undefined, 'undefined hash'],
      [validPlainPassword, '', 'empty hash'],
      ['', validHash, 'empty password'],
    ])('should not crash on invalid input types (%s)', async (password, hash, desc) => {
      bcrypt.compare.mockImplementationOnce(() => {
        throw new Error('bcrypt received invalid arguments');
      });

      await expect(PasswordService.verify(password, hash)).rejects.toThrow();

      // or at minimum: should not crash with unhandled promise rejection
      // (bcrypt.compare usually throws or returns false – test documents behavior)
    });
  });

  describe('Integration / consistency', () => {
    it('hash → verify roundtrip should succeed', async () => {
      const plain = 'RoundtripP@ss2026!';

      // Mock bcrypt to be consistent in this test
      const fakeHash = '$2b$12$roundtripconsistenthashvalue';
      bcrypt.hash.mockResolvedValueOnce(fakeHash);
      bcrypt.compare.mockImplementationOnce((pw, h) => pw === plain && h === fakeHash);

      const hashed = await PasswordService.hash(plain);
      const isValid = await PasswordService.verify(plain, hashed);

      expect(isValid).toBe(true);
      expect(PasswordPolicy.validate).toHaveBeenCalledTimes(1);
    });

    it('verify should fail when policy would reject the password (but already hashed)', async () => {
      const weakPassword = 'weak';
      const someHash = '$2b$12$somehash';

      bcrypt.compare.mockResolvedValueOnce(false);

      const isValid = await PasswordService.verify(weakPassword, someHash);

      expect(PasswordPolicy.validate).not.toHaveBeenCalled();
      expect(isValid).toBe(false);
    });
  });
});
