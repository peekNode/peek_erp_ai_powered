'use strict';

/**
 * Business access guard — runs before every request proxied to core-business.
 *
 * core-business trusts the x-business-id / x-branch-id headers it receives, so the
 * gateway must make sure that:
 *   1. the caller belongs to that business (platform accounts never run business ops),
 *   2. branch-limited callers (branch managers, branch staff) only touch their branch(es),
 *   3. the caller holds the permission for the endpoint being called.
 *
 * Membership + permissions come from core-system (/cs/internal/access), cached briefly.
 */

const http = require('http');
const logger = require('../globals/logger');
const response = require('../utils/response');

const CORE_SYSTEM_URL = new URL(process.env.CORE_SYSTEM_URL || 'http://localhost:7001');
const CACHE_TTL_MS = parseInt(process.env.BUSINESS_ACCESS_CACHE_TTL_MS || '15000', 10);
const cache = new Map(); // `${user}|${business}|${branch}` -> { expiresAt, data }

// ── Endpoint → permission resource ──────────────────────────────────────────
// First match wins; paths are relative to /api/v1/.
const RESOURCES = [
  [/^ai\/usage(\/|$)/, 'BACKEND:AI:USAGE'],
  [/^ai\/actions\/[^/]+\/approve$/, 'BACKEND:AI:ACTION'],
  [/^ai\/provider$/, 'BACKEND:AI:PROVIDER'],
  [/^ai(\/|$)/, 'BACKEND:AI:ASSISTANT'],
  [/^products\/brands(\/|$)/, 'BACKEND:RETAIL:BRAND'],
  [/^products\/(sub-)?categories(\/|$)/, 'BACKEND:RETAIL:CATEGORY'],
  [/^products(\/|$)/, 'BACKEND:RETAIL:PRODUCT'],
  [/^inventory\/current(\/|$)/, 'BACKEND:RETAIL:CURRENT_STOCK'],
  [/^inventory\/(movements|adjustments|expiry)(\/|$)/, 'BACKEND:RETAIL:STOCK_MOVEMENT'],
  [/^sales(\/|$)/, 'BACKEND:RETAIL:SALES'],
  [/^purchases(\/|$)/, 'BACKEND:RETAIL:PURCHASE'],
  [/^installments(\/|$)/, 'BACKEND:RETAIL:INSTALLMENT'],
  [/^reports(\/|$)/, 'BACKEND:RETAIL:REPORT'],
  [/^finance\/banks(\/|$)/, 'BACKEND:FINANCE:ACCOUNT'],
  [/^finance\/transactions\/bank(\/|$)/, 'BACKEND:FINANCE:BANK_TRANSACTION'],
  [/^finance\/transactions\/cash(\/|$)/, 'BACKEND:FINANCE:CASH_TRANSACTION'],
  [/^finance\/cheques(\/|$)/, 'BACKEND:FINANCE:BANK_TRANSACTION'],
  [/^finance\/(credits|transactions)(\/|$)/, 'BACKEND:FINANCE:LEDGER'],
  [/^customers(\/|$)/, 'BACKEND:CRM:CUSTOMER'],
  [/^(suppliers|contracts)(\/|$)/, 'BACKEND:CRM:SUPPLIER'],
  [/^analytics\/(overview|dashboard|revenue|branches|top-products)(\/|$)/, 'BACKEND:OVERVIEW:DASHBOARD'],
  [/^analytics(\/|$)/, 'BACKEND:OVERVIEW:DAILY_ANALYTICS'],
];

/** Sub-actions that need a more specific permission than the HTTP verb implies. */
function actionsFor(method, rel) {
  if (/\/export$/.test(rel)) return ['EXPORT'];
  if (/^purchases\/[^/]+\/receive$/.test(rel)) return ['RECEIVE'];
  if (/^sales\/(returns(\/|$)|[^/]+\/return$)/.test(rel)) return ['REFUND'];
  if (/^ai\/recommendations\/[^/]+\/feedback$/.test(rel)) return ['UPDATE'];
  if (/^ai\/actions\/[^/]+\/approve$/.test(rel)) return ['APPROVE'];
  if (/^installments\/(calculate|contracts\/[^/]+\/payments\/preview)$/.test(rel)) return ['READ', 'LIST', 'CREATE'];
  if (/^customers\/loyalty\/[^/]+\/(earn|redeem)$/.test(rel)) return ['UPDATE'];
  switch (method) {
    case 'GET':
    case 'HEAD':
      return ['LIST', 'READ'];
    case 'POST':
      return ['CREATE'];
    case 'PUT':
    case 'PATCH':
      return ['UPDATE'];
    case 'DELETE':
      return ['DELETE'];
    default:
      return [];
  }
}

/** Permission codes that satisfy this request (any one is enough), or null if unmapped. */
function requiredPermissions(method, path) {
  const rel = path.replace(/^\/api\/v1\//, '').replace(/\/+$/, '');
  const hit = RESOURCES.find(([re]) => re.test(rel));
  if (!hit) return null;
  return actionsFor(method, rel).map((a) => `${hit[1]}:${a}`);
}

function hasAny(granted, required) {
  const set = new Set(granted.map((c) => String(c).toUpperCase()));
  return required.some((code) => {
    const parts = code.split(':');
    return set.has(code) || (parts.length === 4 && set.has(parts.slice(1).join(':')));
  });
}

function fetchAccess({ userUuid, businessUuid, branchUuid }) {
  const qs = new URLSearchParams({ user_uuid: userUuid, business_uuid: businessUuid || '' });
  if (branchUuid) qs.set('branch_uuid', branchUuid);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: CORE_SYSTEM_URL.hostname,
        port: CORE_SYSTEM_URL.port || 80,
        path: `/cs/internal/access?${qs}`,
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
            if (res.statusCode !== 200 || !parsed?.data) {
              return reject(new Error(`access check failed (${res.statusCode})`));
            }
            resolve(parsed.data);
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('core-system access check timeout')));
    req.end();
  });
}

async function getAccess(key, args) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data;
  const data = await fetchAccess(args);
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  if (cache.size > 5000) cache.delete(cache.keys().next().value);
  return data;
}

function startsInstallment(req) {
  if (req.method === 'GET' || !/^\/api\/v1\/sales(\/|$)/.test(req.path)) return false;
  const items = req.body?.items;
  return Array.isArray(items) && items.some((i) => i?.use_installment || i?.installment);
}

const BRANCH_KEYS = ['branch_id', 'branch_uuid', 'source_branch_id'];

function businessAccessGuard() {
  return async (req, res, next) => {
    if (req.method === 'OPTIONS') return next();
    // Never trust a client-supplied scope header
    delete req.headers['x-branch-scope'];
    delete req.headers['x-plan'];

    const userUuid = req.user?.id;
    if (!userUuid) {
      return response.error(res, req, 401, 'Authentication required', { code: 'AUTH_REQUIRED' });
    }
    const businessUuid = req.headers['x-business-id'];
    if (!businessUuid) {
      return response.error(res, req, 400, 'Select a business first', {
        code: 'BUSINESS_REQUIRED',
      });
    }
    const headerBranch = req.headers['x-branch-id'] || null;

    let access;
    try {
      access = await getAccess(`${userUuid}|${businessUuid}|${headerBranch || ''}`, {
        userUuid,
        businessUuid,
        branchUuid: headerBranch,
      });
    } catch (err) {
      logger.error('Business access check failed', {
        error: err.message,
        correlationId: req.correlationId,
      });
      // Fail closed: without the check core-business would trust any header.
      return response.error(res, req, 503, 'Access check unavailable, try again', {
        code: 'ACCESS_CHECK_UNAVAILABLE',
      });
    }

    if (!access.allowed) {
      return response.error(res, req, 403, access.message || 'Access denied', {
        code: access.code || 'FORBIDDEN',
      });
    }

    // ── Branch scope ─────────────────────────────────────────────────────
    if (!access.business_wide) {
      const allowed = access.branch_uuids || [];
      if (!headerBranch) {
        if (allowed.length !== 1) {
          return response.error(res, req, 400, 'Select one of your branches first', {
            code: 'BRANCH_REQUIRED',
          });
        }
        req.headers['x-branch-id'] = allowed[0];
      }
      const requested = [];
      for (const src of [req.query || {}, req.body && typeof req.body === 'object' ? req.body : {}]) {
        for (const k of BRANCH_KEYS) if (src[k]) requested.push(String(src[k]));
      }
      const outside = requested.find((b) => !allowed.includes(b));
      if (outside) {
        return response.error(res, req, 403, 'This branch is outside your access', {
          code: 'BRANCH_OUT_OF_SCOPE',
        });
      }
      req.headers['x-branch-scope'] = JSON.stringify(allowed);
    } else {
      req.headers['x-branch-scope'] = 'all';
    }

    // ── Endpoint permission ──────────────────────────────────────────────
    const required = requiredPermissions(req.method, req.path);
    if (!required) {
      logger.warn('Business route without a permission mapping — denied', {
        method: req.method,
        path: req.path,
      });
      return response.error(res, req, 403, 'This action is not available', {
        code: 'PERMISSION_UNMAPPED',
      });
    }
    // Hire purchase can also be started from the till, by staff without rights to the module itself
    const tillLocked = (access.plan?.locked_modules || []).includes('installments') && startsInstallment(req);
    if (tillLocked || hasAny(access.plan?.locked_permissions || [], required)) {
      return response.error(res, req, 403, `This is not included in the ${access.plan.name} plan. Choose a larger plan to use it.`, {
        code: 'PLAN_UPGRADE_REQUIRED',
      });
    }
    if (!hasAny(access.permissions || [], required)) {
      return response.error(res, req, 403, `Insufficient permissions. Requires: ${required.join(' or ')}`, {
        code: 'PERMISSION_DENIED',
      });
    }

    // What the plan allows, for the services behind (reports and AI assistant)
    req.headers['x-plan'] = JSON.stringify({
      name: access.plan?.name || null,
      reports: access.plan?.reports || 'advanced',
      ai_monthly_tokens: access.plan?.ai_monthly_tokens ?? null,
    });

    // Downstream services see the live permission set, not the (possibly stale) JWT copy
    req.user.permissions = access.permissions;
    return next();
  };
}

module.exports = businessAccessGuard;
module.exports.requiredPermissions = requiredPermissions;
