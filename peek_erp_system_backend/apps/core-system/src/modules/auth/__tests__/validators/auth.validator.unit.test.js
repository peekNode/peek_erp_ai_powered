// src/modules/auth/__tests__/auth.validator.test.js
const AuthValidator = require('../../validators/auth.validator');
const ApiError = require('../../../../utils/ApiError');

describe('AuthValidator', () => {
  describe('validateLogin', () => {
    it('should pass when both email and password are provided', () => {
      const validDto = {
        email: 'user@example.com',
        password: 'StrongPass123!',
      };

      expect(() => {
        AuthValidator.validateLogin(validDto);
      }).not.toThrow();
    });

    it.each([
      [{ email: '', password: 'pass123' }, 'missing email'],
      [{ email: 'user@example.com', password: '' }, 'missing password'],
      [{ email: null, password: 'pass123' }, 'null email'],
      [{ email: 'user@example.com', password: null }, 'null password'],
      [{ email: undefined, password: 'pass123' }, 'undefined email'],
      [{ email: 'user@example.com', password: undefined }, 'undefined password'],
      [{}, 'both fields missing'],
    ])('should throw badRequest when $description', ({ email, password }, description) => {
      const dto = { email, password };

      expect(() => {
        AuthValidator.validateLogin(dto);
      }).toThrow(ApiError);

      expect(() => {
        AuthValidator.validateLogin(dto);
      }).toThrow('Email and password required');

      // Optional: check status code if your ApiError exposes it
      try {
        AuthValidator.validateLogin(dto);
      } catch (err) {
        expect(err.statusCode).toBe(400);
        expect(err.message).toBe('Email and password required');
        expect(err.errorCode).toBe('BAD_REQUEST'); // if you have errorCode
      }
    });

    it('should throw even if extra fields are present (only cares about required ones)', () => {
      const dtoWithExtra = {
        email: 'test@example.com',
        password: 'secret',
        rememberMe: true,
        deviceId: 'abc123',
      };

      expect(() => {
        AuthValidator.validateLogin(dtoWithExtra);
      }).not.toThrow();
    });
  });

  describe('validateRefresh', () => {
    it('should pass when refresh_token is provided', () => {
      const validDto = {
        refresh_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
      };

      expect(() => {
        AuthValidator.validateRefresh(validDto);
      }).not.toThrow();
    });

    it.each([
      [{ refresh_token: '' }, 'empty string'],
      [{ refresh_token: null }, 'null'],
      [{ refresh_token: undefined }, 'undefined'],
      [{}, 'missing field entirely'],
      [{ token: 'something-else' }, 'wrong field name'],
    ])(
      'should throw badRequest when refresh_token is $description',
      ({ refresh_token }, description) => {
        const dto = { refresh_token };

        expect(() => {
          AuthValidator.validateRefresh(dto);
        }).toThrow(ApiError);

        expect(() => {
          AuthValidator.validateRefresh(dto);
        }).toThrow('Refresh token required');

        try {
          AuthValidator.validateRefresh(dto);
        } catch (err) {
          expect(err.statusCode).toBe(400);
          expect(err.message).toBe('Refresh token required');
          // expect(err.errorCode).toBe('BAD_REQUEST'); // optional
        }
      },
    );

    it('should pass even if extra fields exist', () => {
      const dtoWithExtra = {
        refresh_token: 'valid-refresh-token-xyz',
        userAgent: 'Mozilla/5.0 ...',
        ip: '192.168.1.1',
      };

      expect(() => {
        AuthValidator.validateRefresh(dtoWithExtra);
      }).not.toThrow();
    });
  });

  // Optional: Test that ApiError is the correct class being thrown
  describe('Error type consistency', () => {
    it('validateLogin throws instance of ApiError', () => {
      expect(() => AuthValidator.validateLogin({})).toThrow(ApiError);
    });

    it('validateRefresh throws instance of ApiError', () => {
      expect(() => AuthValidator.validateRefresh({})).toThrow(ApiError);
    });
  });
});
