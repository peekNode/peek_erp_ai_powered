// src/modules/auth/constants/auth.constants.js

module.exports = {
  LOGIN_MAX_ATTEMPTS: 5,
  LOCKOUT_DURATION_MINUTES: 30,

  ACCESS_TOKEN_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_IN: '7d',

  PASSWORD_MIN_LENGTH: 8,
};
