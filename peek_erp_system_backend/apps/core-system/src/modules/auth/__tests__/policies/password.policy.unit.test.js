// src/modules/auth/__tests__/password.policy.test.js
const PasswordPolicy = require('../../policies/password.policy');
const ApiError = require('../../../../utils/ApiError');

// Mock the constant
jest.mock('../../constants/auth.constants', () => ({
  PASSWORD_MIN_LENGTH: 8,
}));

describe('PasswordPolicy', () => {
  describe('validate(password)', () => {
    const MIN_LENGTH = 8;

    describe('happy path — valid passwords', () => {
      it.each([
        ['Password123!', 'classic valid case'],
        ['Abcd1234$', 'meets all rules'],
        ['MyP@ssw0rd2025', 'longer password'],
        ['K1sh0b!gan2026', 'mixed case + number + special'],
        ['!@#$%^&*A1', 'minimal length + all required types'],
      ])('should accept %s — %s', (password) => {
        expect(() => PasswordPolicy.validate(password)).not.toThrow();
        expect(PasswordPolicy.validate(password)).toBe(true);
      });
    });

    describe('length validation', () => {
      it.each([
        ['Abcd12!', 7, 'too short'],
        ['', 0, 'empty string'],
        ['A1!', 3, 'very short'],
      ])('should reject "%s" (%d chars) — too short', (password, length) => {
        expect(() => PasswordPolicy.validate(password)).toThrow(ApiError);

        try {
          PasswordPolicy.validate(password);
        } catch (err) {
          expect(err.message).toContain(`at least ${MIN_LENGTH} characters`);
          expect(err.errorCode).toBe('WEAK_PASSWORD');
          expect(err.statusCode).toBe(400);
        }
      });
    });

    describe('uppercase letter requirement', () => {
      it.each([
        ['password123!', 'all lowercase'],
        ['12345678!', 'no letters at all'],
        ['123abc!xyz', 'only lowercase'],
      ])('should reject %s — missing uppercase', (password, desc) => {
        expect(() => PasswordPolicy.validate(password)).toThrow(/uppercase letter/);
      });
    });

    describe('number requirement', () => {
      it.each([
        ['Password!@#', 'no digits'],
        ['ABCDefgh!', 'letters + special only'],
      ])('should reject %s — missing number', (password) => {
        expect(() => PasswordPolicy.validate(password)).toThrow(/number/);
      });
    });

    describe('special character requirement', () => {
      it.each([
        ['Password123', 'no special chars'],
        ['Abcd1234efgh', 'letters + numbers only'],
        ['StrongPass99', 'no special'],
      ])('should reject %s — missing special char', (password, desc) => {
        expect(() => PasswordPolicy.validate(password)).toThrow(/special character/);
      });
    });

    describe('multiple failing rules — should report first failure only', () => {
      it('should throw on first violation (length)', () => {
        expect(() => PasswordPolicy.validate('Ab1!')).toThrow(/at least 8 characters/);
      });

      it('should throw on first violation (uppercase) when length is ok', () => {
        expect(() => PasswordPolicy.validate('password123!')).toThrow(/uppercase letter/);
      });

      it('should throw on first violation (number) when length & uppercase ok', () => {
        expect(() => PasswordPolicy.validate('Password!')).toThrow(/number/);
      });
    });

    describe('edge cases & safety', () => {
      it('should reject non-string input gracefully', () => {
        const invalidInputs = [123, true, null, undefined, {}, [], () => {}];

        invalidInputs.forEach((input) => {
          expect(() => PasswordPolicy.validate(input)).toThrow(ApiError);
          expect(() => PasswordPolicy.validate(input)).toThrow(/at least \d+ characters/); // fails length check first
        });
      });

      it('should accept password with more than just the required special chars', () => {
        expect(() => PasswordPolicy.validate('P@ssw0rd!@#$%^&*()_+-=[]{}|')).not.toThrow();
      });

      it('should treat whitespace as valid characters (but still require other rules)', () => {
        // space is not special char → should fail special char rule
        expect(() => PasswordPolicy.validate('Pass word123 ')).toThrow(/special character/);
      });
    });

    describe('error shape consistency', () => {
      it('should always throw ApiError with correct properties', () => {
        try {
          PasswordPolicy.validate('weak');
        } catch (err) {
          expect(err).toBeInstanceOf(ApiError);
          expect(err.statusCode).toBe(400);
          expect(err.errorCode).toBe('WEAK_PASSWORD');
          expect(typeof err.message).toBe('string');
          expect(err.message).toMatch(/(characters|uppercase|number|special)/);
        }
      });
    });
  });
});
