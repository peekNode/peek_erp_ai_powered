// apps/core-system/src/app.js
const express = require('express');
const helmet = require('helmet');
const path = require('path');

const contextMiddleware = require('./middlewares/context.middleware');
const errorMiddleware = require('./middlewares/error.middleware');
const requestLogger = require('./middlewares/requestLogger.middleware');
const gatewayGuard = require('./middlewares/gateway-guard.middleware');
const { loadRbacContext } = require('./middlewares/rbac.middleware');
const { enforceTenantScope } = require('./middlewares/tenant-scope.middleware');

// ── Routes ──────────────────────────────────────────────────────────────────
const authRoutes = require('./modules/auth/auth.routes');
const roleRoutes = require('./modules/rbac/routes/role.routes');
const permissionRoutes = require('./modules/rbac/routes/permission.routes');
const permissionGroupRoutes = require('./modules/rbac/routes/permission-group.routes');
const mePermissionsRoutes = require('./modules/rbac/routes/me-permissions.routes');
const userRoleRoutes = require('./modules/rbac/routes/user-role.routes');
const userRoutes = require('./modules/users/routes/user.routes');
const businessRoutes = require('./modules/business/routes/business.routes');
const branchRoutes = require('./modules/business/routes/branch.routes');
const settingRoutes = require('./modules/settings/routes/setting.routes');
const internalSettingRoutes = require('./modules/settings/routes/internal.settings.routes');
const subscriptionPlanRoutes = require('./modules/subscription/routes/subscriptionPlan.routes');
const subscriptionRoutes = require('./modules/subscription/routes/subscription.routes');
const paymentRoutes = require('./modules/subscription/routes/payment.routes');
const cardRoutes = require('./modules/subscription/routes/card.routes');
const stripeRoutes = require('./modules/subscription/routes/stripe.routes');
const bankTransferRoutes = require('./modules/subscription/routes/bankTransfer.routes');
const tokenRoutes = require('./modules/tokens/routes/token.routes');
const customerDisplayRoutes = require('./modules/customer-display/routes/customerDisplay.routes');

const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./docs/swagger');

const app = express();

// ── Security & parsing ───────────────────────────────────────────────────────
app.use(helmet());
app.use(
  express.json({
    // Stripe signs the exact bytes of its messages
    verify: (req, _res, buf) => {
      if (req.originalUrl.startsWith('/cs/api/v1/stripe/webhook')) req.rawBody = buf;
    },
  }),
);

// ── Static uploads (customer display images) ─────────────────────────────────
app.use(
  '/cs/static/customer-display',
  express.static(path.join(process.cwd(), 'uploads', 'customer-display'), {
    dotfiles: 'deny',
    index: false,
    // Pictures only; even a file that slipped through could not run scripts
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    },
  }),
);

// Bank-transfer receipts are private: see GET /bank-transfer/admin/submissions/:uuid/receipt

// ── Gateway guard (enforces x-gateway-secret on all routes except /health) ──
app.use(gatewayGuard);

// ── Context injection (populates req.context from gateway-forwarded headers) ─
app.use(contextMiddleware);

// ── Request logging ──────────────────────────────────────────────────────────
app.use(requestLogger);

// ── RBAC context loader (populates req.rbac from DB) ────────────────────────
// Applied globally so any route can use requirePermission / requireRoleType
app.use(loadRbacContext);

// ── Tenant scope (business users stay inside their business / branches) ─────
app.use(enforceTenantScope);

// ── Auth routes (public — no RBAC guard) ────────────────────────────────────
app.use('/cs/api/v1/auth', authRoutes);

// ── RBAC-protected routes ────────────────────────────────────────────────────
app.use('/cs/api/v1/roles', roleRoutes);
app.use('/cs/api/v1/permissions', permissionRoutes);
app.use('/cs/api/v1/permission-groups', permissionGroupRoutes);
app.use('/cs/api/v1/me', mePermissionsRoutes);
app.use('/cs/api/v1/user-roles', userRoleRoutes);
app.use('/cs/api/v1/users', userRoutes);
app.use('/cs/api/v1/businesses', businessRoutes);
app.use('/cs/api/v1/branches', branchRoutes);
app.use('/cs/api/v1/settings', settingRoutes);

// ── Internal settings (gateway-secret only, no JWT needed) ───────────────────
app.use('/cs/internal/settings', internalSettingRoutes);
// ── Internal access check (gateway → before proxying business operations) ───
app.use('/cs/internal/access', require('./modules/rbac/routes/internal-access.routes'));
// Business name, branches and staff names for services without those tables
app.use('/cs/internal/directory', require('./modules/rbac/routes/internal-directory.routes'));
// Subscription status of a business, for the gateway's subscription guard
app.use(
  '/cs/internal/subscription-status',
  require('./modules/subscription/routes/internal.subscription.routes'),
);

// ── Subscription & Payment routes ────────────────────────────────────────────
app.use('/cs/api/v1/subscription-plans', subscriptionPlanRoutes);
app.use('/cs/api/v1/subscriptions', subscriptionRoutes);
app.use('/cs/api/v1/payments', paymentRoutes);
app.use('/cs/api/v1/cards', cardRoutes);
app.use('/cs/api/v1/stripe', stripeRoutes);
app.use('/cs/api/v1/bank-transfer', bankTransferRoutes);
app.use('/cs/api/v1/tokens', tokenRoutes);
app.use('/cs/api/v1/customer-display', customerDisplayRoutes);
// Demo and application requests from the public website
app.use('/cs/api/v1/contact-requests', require('./modules/contact/contact.routes'));

// ── API Docs (non-production only) ──────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  app.use('/cs/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'core-system' });
});

// ── Global error handler (MUST be last) ─────────────────────────────────────
app.use(errorMiddleware);

module.exports = app;
