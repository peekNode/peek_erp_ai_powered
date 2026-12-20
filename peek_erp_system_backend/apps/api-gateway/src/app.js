const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const correlationMiddleware = require('./middlewares/correlation.middleware');
const requestLogger = require('./middlewares/request-logger.middleware');
const rateLimiter = require('./middlewares/rate-limit.middleware');
const authMiddleware = require('./middlewares/auth.middleware');
const contextMiddleware = require('./middlewares/context.middleware');
const subscriptionGuard = require('./middlewares/subscription-guard.middleware');
const errorMiddleware = require('./middlewares/error.middleware');

const { initRoutes } = require('./bootstrap/routes');

const app = express();

/**
 * 🌐 Trust Proxy
 * REQUIRED: Next.js (port 3000) proxies requests to gateway (port 8000)
 * and sets X-Forwarded-For. Without this, express-rate-limit treats ALL
 * proxied requests as the same IP, instantly exhausting the shared limit.
 */
app.set('trust proxy', 1);

/**
 * 🔐 Security Middlewares
 */
app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
    credentials: true, // Allow cookies, authorization headers
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Correlation-ID',
      'X-Requested-With',
      'x-business-id',
      'x-branch-id',
    ],
    exposedHeaders: ['X-Correlation-ID'],
    maxAge: 7200, // Cache preflight for 2 hours
  }),
);

app.use(helmet());

/**
 * 📦 Body Parsing
 */
app.use(
  express.json({
    limit: '1mb',
    // Stripe signs the exact bytes of its messages, so they are passed on unchanged
    verify: (req, _res, buf) => {
      if (req.originalUrl.startsWith('/api/v1/stripe/webhook')) req.rawBody = buf;
    },
  }),
);

/**
 * 🔁 Core Middlewares (ORDER MATTERS)
 * Auth runs BEFORE rate limiter so req.user.uuid can be used as the rate limit key.
 * authMiddleware is a pure synchronous JWT decode — no DB calls — so this is safe.
 */
app.use(correlationMiddleware);
// A server for a single client (PUBLIC_SITE=false) takes no sign-ups or contact requests from outside
if (process.env.PUBLIC_SITE === 'false') {
  const closed = new Set(['/api/v1/auth/register', '/api/v1/contact-requests']);
  app.use((req, res, next) =>
    req.method === 'POST' && closed.has(req.path.replace(/\/+$/, ''))
      ? res.status(404).json({ success: false, message: 'Not found' })
      : next(),
  );
}
app.use(requestLogger);
app.use(authMiddleware); // must be before rateLimiter
app.use(rateLimiter()); // keyed by req.user.uuid (falls back to IP)
app.use(contextMiddleware);
app.use(subscriptionGuard());

/**
 * 🚀 Dynamic Routes (RPC + EVENT)
 */
app.wsProxies = initRoutes(app);

/**
 * ❌ Global Error Handler (ALWAYS LAST)
 */
app.use(errorMiddleware);

module.exports = app;
