const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');

const VALIDATE_OPTIONS = {
  validate: { xForwardedForHeader: false, ip: false },
};

/**
 * Login — 10 failed attempts per account per 15 minutes.
 *
 * Keyed by email (falling back to IP): every login reaches core-system through
 * the gateway, so an IP key put all users in one bucket and 10 logins in total
 * (successful ones included) locked everybody out. Successful logins do not count.
 */
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email ? `login:${email}` : ipKeyGenerator(req.ip || '');
  },
  standardHeaders: true,
  legacyHeaders: false,
  ...VALIDATE_OPTIONS,
  message: {
    success: false,
    error_code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many login attempts. Please try again after 15 minutes.',
  },
});

/**
 * OTP / 2FA — 5 attempts per 15 minutes.
 */
const otpRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  ...VALIDATE_OPTIONS,
  message: {
    success: false,
    error_code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many OTP attempts. Please try again after 15 minutes.',
  },
});

/**
 * Password reset — 3 requests per hour.
 */
const passwordResetRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  ...VALIDATE_OPTIONS,
  message: {
    success: false,
    error_code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many password reset requests. Please try again after an hour.',
  },
});

/**
 * Public website forms: 5 requests per hour from one address, and 100 per hour in total because
 * the address in x-forwarded-for can be made up.
 */
const contactMessage = {
  success: false,
  error_code: 'RATE_LIMIT_EXCEEDED',
  message: 'Too many requests. Please try again in an hour.',
};
const contactRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return `contact:${ipKeyGenerator(forwarded || req.ip || '')}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  ...VALIDATE_OPTIONS,
  message: contactMessage,
});
const contactTotalLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  keyGenerator: () => 'contact',
  standardHeaders: false,
  legacyHeaders: false,
  ...VALIDATE_OPTIONS,
  message: contactMessage,
});

module.exports = {
  contactRateLimit,
  contactTotalLimit,
  loginRateLimit,
  otpRateLimit,
  passwordResetRateLimit,
};
