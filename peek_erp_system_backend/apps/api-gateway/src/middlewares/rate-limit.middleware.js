const rateLimit = require('express-rate-limit');

/**
 * 🚦 API Gateway Rate Limiter (express-rate-limit v8)
 *
 * - Completely disabled in development (NODE_ENV !== 'production')
 * - In production: keyed by user UUID → X-Forwarded-For → req.ip
 * - validate: false suppresses ALL v8 validation warnings (including
 *   the X-Forwarded-For warning; trust proxy is set at app level)
 */
function createRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000, // 15 min
    max: options.max ?? (Number(process.env.RATE_LIMIT_MAX) || 500), // requests per window
    standardHeaders: 'draft-7',
    legacyHeaders: false,

    // ✅ Bypass rate limiting entirely in local development
    skip: () => process.env.NODE_ENV !== 'production',

    // Key by user UUID when available, otherwise fall back to real IP
    keyGenerator: (req) => {
      if (req.user?.uuid) return `user:${req.user.uuid}`;
      if (req.user?.id) return `user:${req.user.id}`;
      const forwarded = req.headers['x-forwarded-for'];
      if (forwarded) return `ip:${forwarded.split(',')[0].trim()}`;
      return `ip:${req.ip ?? 'unknown'}`;
    },

    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: 'Too many requests. Please slow down.',
        retryAfter: `${Math.ceil((options.windowMs ?? 15 * 60 * 1000) / 60000)} minutes`,
        correlationId: req.correlationId,
      });
    },

    // Disable v8's built-in validation checks — we handle trust proxy in app.js
    validate: false,
  });
}

module.exports = createRateLimiter;
