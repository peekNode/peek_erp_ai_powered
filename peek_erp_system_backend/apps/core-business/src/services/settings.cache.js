/**
 * settings.cache.js
 *
 * A lightweight, fire-and-forget settings cache for core-business.
 *
 * Fetches all setting definitions + business-level overrides from core-system's
 * internal settings endpoint, caches them in memory, and refreshes on a
 * configurable interval.
 *
 * Usage:
 *   const settingsCache = require('./settings.cache');
 *
 *   // Read a setting for a specific business (falls back to global default)
 *   const threshold = settingsCache.getForBusiness(businessId, 'Notification.high_value_sale_threshold', 50000);
 *
 *   // Read a global default (ignores business overrides)
 *   const days = settingsCache.getDefault('Inventory.expiry_alert_days', 30);
 *
 * The cache is refreshed at startup (after a short delay) and then every
 * SETTINGS_CACHE_TTL_MS milliseconds.  All errors are logged and gracefully
 * swallowed so workflow code never fails because of settings.
 */

const http = require('http');
const logger = require('../globals/logger');

const CORE_SYSTEM_HOST = process.env.CORE_SYSTEM_HOST || 'localhost';
const CORE_SYSTEM_PORT = parseInt(process.env.CORE_SYSTEM_PORT) || 7001;
const GATEWAY_SECRET = process.env.GATEWAY_SECRET || 'peek-erp-gateway-secret-2025';

const STARTUP_DELAY_MS = 20_000; // wait for core-system to be ready
const TTL_MS = parseInt(process.env.SETTINGS_CACHE_TTL_MS) || 10 * 60 * 1000; // 10 min

// ─────────────────────────────────────────────────────────────────────────────
// Internal state
// ─────────────────────────────────────────────────────────────────────────────

/**
 * globalCache: key => { default_value, data_type, ... }
 * businessCache: businessUuid => { key => effective_value }
 */
let globalCache = {}; // "Category.key" → definition object (default)
let businessCache = {}; // businessUuid  → { "Category.key" → value string }
let lastRefreshedAt = null;

/** Businesses that have been observed at runtime — refreshed on each global cache tick */
const trackedBusinessIds = new Set();
/** Dedupe concurrent HTTP fetches per business */
const businessRefreshInflight = new Map();

// ─────────────────────────────────────────────────────────────────────────────
// HTTP helper
// ─────────────────────────────────────────────────────────────────────────────

function fetchSettings(businessUuid) {
  return new Promise((resolve, reject) => {
    const qs = businessUuid ? `?business_uuid=${businessUuid}` : '';
    const path = `/cs/internal/settings${qs}`;

    const options = {
      hostname: CORE_SYSTEM_HOST,
      port: CORE_SYSTEM_PORT,
      path,
      method: 'GET',
      headers: {
        'x-gateway-secret': GATEWAY_SECRET,
        'Content-Type': 'application/json',
      },
    };

    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed?.data || {});
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${raw.slice(0, 200)}`));
          }
        } catch (e) {
          reject(new Error(`JSON parse error: ${e.message}`));
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(8000, () => {
      req.destroy(new Error('Settings fetch timed out'));
    });
    req.end();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Refresh logic
// ─────────────────────────────────────────────────────────────────────────────

async function refreshGlobalDefaults() {
  try {
    const data = await fetchSettings(null);
    if (data?.settings && typeof data.settings === 'object') {
      globalCache = data.settings;
      lastRefreshedAt = new Date();
      logger.info(`[SettingsCache] Refreshed ${Object.keys(globalCache).length} definitions`);
    }

    // Re-merge business overrides for every business we have seen (keeps overrides fresh).
    const ids = Array.from(trackedBusinessIds);
    if (ids.length) {
      const results = await Promise.allSettled(ids.map((id) => refreshBusinessCache(id)));
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed) {
        logger.warn(`[SettingsCache] ${failed}/${ids.length} business override refresh(es) failed`);
      }
    }
  } catch (err) {
    logger.warn(`[SettingsCache] Global refresh failed (non-critical): ${err.message}`);
  }
}

/**
 * Pre-fetch overrides for a specific business and warm the businessCache.
 * Called lazily on first access per business.
 */
async function refreshBusinessCache(businessUuid) {
  try {
    const data = await fetchSettings(businessUuid);
    if (data?.settings && typeof data.settings === 'object') {
      const overrides = {};
      for (const [flatKey, def] of Object.entries(data.settings)) {
        overrides[flatKey] = def.value; // effective value (override || default)
      }
      businessCache[businessUuid] = overrides;
    }
  } catch (err) {
    logger.warn(`[SettingsCache] Business (${businessUuid}) refresh failed: ${err.message}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse a string value to the appropriate JavaScript type.
 */
function coerce(raw, dataType, fallback) {
  if (raw === null || raw === undefined) return fallback;
  try {
    switch (dataType) {
      case 'boolean':
        return raw === true || raw === 'true' || raw === '1' || raw === 1;
      case 'number': {
        const n = Number(raw);
        return Number.isFinite(n) ? n : fallback;
      }
      case 'json':
        return JSON.parse(raw);
      default:
        return String(raw);
    }
  } catch {
    return fallback;
  }
}

/**
 * Get the global default value for a setting.
 * @param {string} flatKey - "Category.key" e.g. "Notification.high_value_sale_threshold"
 * @param {*} fallback - Value to return if the setting is not found
 */
function getDefault(flatKey, fallback) {
  const def = globalCache[flatKey];
  if (!def) return fallback;
  return coerce(def.default_value, def.data_type, fallback);
}

/**
 * Get the effective value for a business (override > global default > fallback).
 *
 * Note: Business cache is populated lazily.  On first call for a new businessUuid
 * the cache may not yet have overrides and will return the global default.
 * The next refresh cycle (or an explicit warm-up) will pick up overrides.
 *
 * @param {string} businessUuid
 * @param {string} flatKey
 * @param {*} fallback
 */
function getForBusiness(businessUuid, flatKey, fallback) {
  if (businessUuid) {
    trackedBusinessIds.add(businessUuid);
    // Warm overrides in the background on first access (sync callers see defaults until fetch completes).
    if (!businessCache[businessUuid] && !businessRefreshInflight.has(businessUuid)) {
      const p = refreshBusinessCache(businessUuid);
      businessRefreshInflight.set(businessUuid, p);
      p.finally(() => {
        businessRefreshInflight.delete(businessUuid);
      });
    }
  }

  if (businessUuid && businessCache[businessUuid]) {
    const raw = businessCache[businessUuid][flatKey];
    if (raw !== undefined) {
      const def = globalCache[flatKey];
      return coerce(raw, def?.data_type, fallback);
    }
  }
  return getDefault(flatKey, fallback);
}

/**
 * Await effective business-level settings from core-system (deduped per business).
 * Call from async workflows before reading getForBusiness when overrides must apply immediately.
 */
async function ensureBusiness(businessUuid) {
  if (!businessUuid) return;
  trackedBusinessIds.add(businessUuid);
  if (businessRefreshInflight.has(businessUuid)) {
    await businessRefreshInflight.get(businessUuid);
    return;
  }
  const p = refreshBusinessCache(businessUuid);
  businessRefreshInflight.set(businessUuid, p);
  try {
    await p;
  } finally {
    businessRefreshInflight.delete(businessUuid);
  }
}

/**
 * Trigger a lazy refresh for a specific business (fire-and-forget).
 * Useful to call after a business setting is updated.
 */
function invalidateBusiness(businessUuid) {
  if (!businessUuid) return;
  delete businessCache[businessUuid];
  businessRefreshInflight.delete(businessUuid);
  setImmediate(() => refreshBusinessCache(businessUuid).catch(() => {}));
}

/**
 * Start the periodic refresh cycle.
 * Call once from server.js after DB is ready.
 */
function startSettingsCache() {
  logger.info(`[SettingsCache] Starting — TTL: ${TTL_MS / 1000}s`);

  // Initial load (delayed slightly so core-system has time to boot)
  setTimeout(refreshGlobalDefaults, STARTUP_DELAY_MS);

  // Periodic global refresh
  setInterval(refreshGlobalDefaults, TTL_MS);
}

module.exports = {
  startSettingsCache,
  getDefault,
  getForBusiness,
  ensureBusiness,
  invalidateBusiness,
  /** Expose last refresh time for health checks */
  get lastRefreshedAt() {
    return lastRefreshedAt;
  },
};
