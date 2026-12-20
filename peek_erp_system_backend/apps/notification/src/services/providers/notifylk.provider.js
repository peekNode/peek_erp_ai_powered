/**
 * notify.lk SMS gateway (Sri Lanka): https://app.notify.lk/api/v1/send
 * Settings in the environment: NOTIFY_LK_USER_ID, NOTIFY_LK_API_KEY, NOTIFY_LK_SENDER_ID.
 * Without them SMS is switched off and send() reports `skipped`.
 */
const URL_SEND = 'https://app.notify.lk/api/v1/send';

function isConfigured() {
  return Boolean(process.env.NOTIFY_LK_USER_ID && process.env.NOTIFY_LK_API_KEY && process.env.NOTIFY_LK_SENDER_ID);
}

/**
 * A Sri Lankan mobile number in the form notify.lk wants: 94XXXXXXXXX.
 * Accepts 07X…, 7X…, 947X… and +94…, with spaces or dashes. Returns null if it is not one.
 */
function normalizePhone(raw) {
  let d = String(raw || '').replace(/[^\d]/g, '');
  if (d.startsWith('0094')) d = d.slice(2);
  if (d.length === 10 && d.startsWith('0')) d = '94' + d.slice(1);
  if (d.length === 9) d = '94' + d;
  return /^94\d{9}$/.test(d) ? d : null;
}

/** Number with all but the last 3 digits hidden, for logs */
const maskPhone = (p) => (p ? p.slice(0, 4) + '*****' + p.slice(-3) : '');

/**
 * @returns {Promise<{status:'sent'|'failed'|'skipped', to?:string, error?:string, segments:number}>}
 */
async function send(rawPhone, message) {
  const segments = Math.max(1, Math.ceil(String(message).length / 160));
  if (!isConfigured()) return { status: 'skipped', error: 'SMS is not configured', segments };
  const to = normalizePhone(rawPhone);
  if (!to) return { status: 'skipped', error: 'Not a Sri Lankan mobile number', segments };

  const params = new URLSearchParams({
    user_id: process.env.NOTIFY_LK_USER_ID,
    api_key: process.env.NOTIFY_LK_API_KEY,
    sender_id: process.env.NOTIFY_LK_SENDER_ID,
    to,
    message: String(message),
  });
  // Tamil or other non-Latin text needs the unicode type
  if (/[^\x00-\x7F]/.test(message)) params.set('type', 'unicode');

  try {
    // GET with the values in the address, as in notify.lk's examples
    const res = await fetch(`${URL_SEND}?${params}`, { signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.status === 'success') return { status: 'sent', to, segments };
    return { status: 'failed', to, segments, error: data.message || data.errors || `HTTP ${res.status}` };
  } catch (e) {
    return { status: 'failed', to, segments, error: e.message };
  }
}

module.exports = { send, isConfigured, normalizePhone, maskPhone };
