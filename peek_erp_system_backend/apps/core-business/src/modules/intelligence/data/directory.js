'use strict';

/** Business, branch and staff names plus effective settings, from core-system. */

const http = require('http');
const { CACHE } = require('../config');

const HOST = process.env.CORE_SYSTEM_HOST || 'localhost';
const PORT = parseInt(process.env.CORE_SYSTEM_PORT, 10) || 7001;

function call(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        method,
        hostname: HOST,
        port: PORT,
        path,
        headers: {
          'x-gateway-secret': process.env.GATEWAY_SECRET || 'peek-erp-gateway-secret-2025',
          ...(payload && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
        },
        timeout: 5000,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) throw new Error(`core-system answered ${res.statusCode}`);
            resolve(JSON.parse(raw).data);
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('core-system timeout')));
    req.end(payload);
  });
}
const getJson = (path) => call('GET', path);

const cache = new Map();

async function getDirectory(businessId) {
  const hit = cache.get(businessId);
  if (hit && hit.expires > Date.now()) return hit.data;
  const data = await getJson(`/cs/internal/directory?business_uuid=${encodeURIComponent(businessId)}`);
  if (!data) throw new Error('Business not found');
  if (cache.size > 500) cache.clear();
  cache.set(businessId, { data, expires: Date.now() + CACHE.directoryMs });
  return data;
}

/** Not cached, so a changed language applies to the very next question. */
async function getAiSettings(businessId, userId) {
  const qs = new URLSearchParams({ business_uuid: businessId, user_uuid: userId });
  const { settings = {} } = (await getJson(`/cs/internal/settings?${qs}`)) || {};
  const value = (key, fallback) => settings[key]?.value ?? fallback;
  return {
    language: value('AI Assistant.ai_language', 'Auto'),
    style: value('AI Assistant.ai_answer_style', 'Short') === 'Detailed' ? 'Detailed' : 'Short',
    enabled: String(value('AI Assistant.ai_enabled', 'true')) !== 'false',
    monthlyTokenLimit: Number(value('AI Assistant.ai_monthly_token_limit', 2000000)) || 0,
    timezone: value('General.timezone', 'Asia/Colombo'),
  };
}

/** Save the caller's own answer language and length. */
const savePreferences = (businessId, userId, { language, style }) =>
  call('PATCH', '/cs/internal/settings/user', {
    business_uuid: businessId,
    user_uuid: userId,
    values: { ...(language && { ai_language: language }), ...(style && { ai_answer_style: style }) },
  });

module.exports = { getDirectory, getAiSettings, savePreferences };
