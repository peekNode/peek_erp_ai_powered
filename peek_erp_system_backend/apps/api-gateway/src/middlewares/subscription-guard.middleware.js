const http = require('http');
const response = require('../utils/response');

const CORE_SYSTEM_HOST = process.env.CORE_SYSTEM_HOST || 'localhost';
const CORE_SYSTEM_PORT = parseInt(process.env.CORE_SYSTEM_PORT || '7001', 10);

const CACHE_TTL_MS = parseInt(process.env.SUBSCRIPTION_GUARD_CACHE_TTL_MS || '60000', 10);
const cache = new Map(); // businessId -> { ok, expiresAt, payload }

function isBypassedPath(path) {
  if (!path) return true;
  return (
    path.startsWith('/api/v1/auth') ||
    // Required for bootstrapping UI session + RBAC
    path.startsWith('/api/v1/me') ||
    // Notifications should not be blocked by subscription guard
    path.startsWith('/api/v1/notifications') ||
    // Allow initial context load + business switching without requiring subscription
    path.startsWith('/api/v1/businesses') ||
    path.startsWith('/api/v1/branches') ||
    path.startsWith('/api/v1/subscription-plans') ||
    path.startsWith('/api/v1/subscriptions') ||
    path.startsWith('/api/v1/payments') ||
    path.startsWith('/api/v1/cards') ||
    path.startsWith('/api/v1/stripe') ||
    path.startsWith('/api/v1/bank-transfer') ||
    path.startsWith('/docs') ||
    path.startsWith('/docs.json')
  );
}

function isSuperAdmin(req) {
  const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
  const norm = roles
    .map((r) => {
      if (!r) return '';
      if (typeof r === 'string') return r;
      // Support tokens that embed role objects.
      return r.name || r.key || r.slug || r.code || '';
    })
    .filter(Boolean)
    .map((r) => String(r).trim().toLowerCase());

  return (
    norm.includes('super_admin') ||
    norm.includes('superadmin') ||
    norm.includes('system') ||
    norm.includes('system_admin') ||
    norm.includes('systemadmin')
  );
}

/**
 * Service-to-service check about the business itself. It must not depend on who is
 * asking: the answer is cached for every user of the business.
 */
function fetchSubscriptionStatus(businessId) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: CORE_SYSTEM_HOST,
        port: CORE_SYSTEM_PORT,
        path: `/cs/internal/subscription-status?business_uuid=${encodeURIComponent(businessId)}`,
        method: 'GET',
        headers: {
          'x-gateway-secret': process.env.GATEWAY_SECRET || 'peek-erp-gateway-secret-2025',
        },
        timeout: 5000,
      },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            if (res.statusCode !== 200 || typeof parsed?.data?.active !== 'boolean') {
              return reject(new Error(`subscription check failed (${res.statusCode})`));
            }
            return resolve(parsed.data.active);
          } catch (e) {
            return reject(e);
          }
        });
      },
    );

    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('core-system subscription check timeout')));
    req.end();
  });
}

function subscriptionGuard() {
  return async (req, res, next) => {
    try {
      if (req.method === 'OPTIONS') return next();
      if (!req.user) return next(); // auth middleware will handle protected routes elsewhere
      if (isSuperAdmin(req)) return next();
      if (isBypassedPath(req.path)) return next();

      const businessId = req.headers['x-business-id'];
      if (!businessId) return next();

      const cached = cache.get(businessId);
      const now = Date.now();
      if (cached && cached.expiresAt > now) {
        if (cached.ok) return next();
        return response.error(res, req, 403, 'Active subscription required', {
          code: 'SUBSCRIPTION_REQUIRED',
        });
      }

      const ok = await fetchSubscriptionStatus(businessId);
      cache.set(businessId, { ok, expiresAt: now + CACHE_TTL_MS });

      if (ok) return next();
      return response.error(res, req, 403, 'Active subscription required', {
        code: 'SUBSCRIPTION_REQUIRED',
      });
    } catch (_e) {
      // Never block business flow on guard failure; allow request through.
      return next();
    }
  };
}

module.exports = subscriptionGuard;
