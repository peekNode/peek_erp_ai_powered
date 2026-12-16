const {
  ACCESS_TOKEN_EXPIRES_IN,
  REFRESH_TOKEN_EXPIRES_IN,
  REMEMBER_TOKEN_EXPIRES_IN,
} = require('../constants/auth.constants');

class TokenPolicy {
  constructor() {
    throw new Error('TokenPolicy is a static utility class and cannot be instantiated');
  }

  static accessExpiry() {
    return ACCESS_TOKEN_EXPIRES_IN;
  }

  static refreshExpiry(remember = false) {
    return remember ? REMEMBER_TOKEN_EXPIRES_IN : REFRESH_TOKEN_EXPIRES_IN;
  }
}

module.exports = TokenPolicy;
