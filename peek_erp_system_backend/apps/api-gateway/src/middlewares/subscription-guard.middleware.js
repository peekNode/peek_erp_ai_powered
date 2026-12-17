const http = require('http');
const logger = require('../globals/logger');
const response = require('../utils/response');

const CORE_SYSTEM_HOST = process.env.CORE_SYSTEM_HOST || 'localhost';
const CORE_SYSTEM_PORT = parseInt(process.env.CORE_SYSTEM_PORT || '7001', 10);

const CACHE_TTL_MS = parseInt(process.env.SUBSCRIPTION_GUARD_CACHE_TTL_MS || '15000', 10);
const cache = new Map(); // userId -> { status, expiresAt }

/** Reachable for a business that has not bought a plan yet. */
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
 * Asks core-system about the business the user belongs to. The x-business-id header is not used:
 * the browser could change or leave it out.
 */
function fetchSubscriptionStatus(userId) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: CORE_SYSTEM_HOST,
        port: CORE_SYSTEM_PORT,
        path: `/cs/internal/subscription-status?user_uuid=${encodeURIComponent(userId)}`,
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
            if (res.statusCode !== 200 || typeof parsed?.data?.state !== 'string') {
              return reject(new Error(`subscription check failed (${res.statusCode})`));
            }
            return resolve(parsed.data);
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

async function getStatus(userId) {
  const hit = cache.get(userId);
  if (hit && hit.expiresAt > Date.now()) return hit.status;
  const status = await fetchSubscriptionStatus(userId);
  if (cache.size > 5000) cache.clear();
  cache.set(userId, { status, expiresAt: Date.now() + CACHE_TTL_MS });
  return status;
}

/**
 * After the grace period nothing works for a business any more, whatever token its users still
 * have. During the grace period everything works.
 */
function subscriptionGuard() {
  return async (req, res, next) => {
    if (req.method === 'OPTIONS') return next();
    const userId = req.user?.id;
    if (!userId) return next(); // auth middleware will handle protected routes elsewhere
    if (isSuperAdmin(req)) return next();
    // Signing in and out
    if (req.path.startsWith('/api/v1/auth')) return next();

    let status;
    try {
      status = await getStatus(userId);
    } catch (err) {
      // Business requests are checked again in business-access.middleware, which then refuses
      logger.error('Subscription check failed', { error: err.message });
      return next();
    }

    if (status.state === 'blocked') {
      return response.error(res, req, 403, status.message, { code: 'SUBSCRIPTION_ENDED' });
    }
    if (status.state === 'none' && req.headers['x-business-id'] && !isBypassedPath(req.path)) {
      return response.error(res, req, 403, 'Active subscription required', {
        code: 'SUBSCRIPTION_REQUIRED',
      });
    }
    return next();
  };
}

module.exports = subscriptionGuard;
