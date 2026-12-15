'use strict';
/**
 * Everything around the trading data: extra staff roles, settings, customer displays,
 * billing history, other tenants for the platform screens, and notifications.
 * Every step checks what exists first, so re-runs only add what is missing.
 */
const fs = require('fs');
const path = require('path');
const { STAFF, SYSTEM_LOGIN, DEMO_ADMIN, DEMO_PASSWORD, OWNER_LOGIN, api, rowsOf, dataOf, idOf, login, actAs, ctx, log } = require('./demo-data');
const db = require('./demo-data-db');

const DAY = 86400000;
const { CORE_SYSTEM, NOTIFICATION } = db;
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

async function tolerant(label, method, url, body) {
  const r = await api(method, url, body, { allowFail: true });
  if (r.__error) log(`${label} failed: ${r.status} ${r.message || r.error?.message || ''}`);
  return r.__error ? null : r;
}
async function as(email, businessId = null, branchId = null) {
  Object.assign(ctx, { businessId, branchId });
  await actAs(email);
}
function upload(field, file, extra = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries(extra)) f.append(k, String(v));
  f.append(field, new Blob([fs.readFileSync(path.join(__dirname, 'assets', file))], { type: 'image/png' }), file);
  return f;
}

// ─── custom roles that show fine-grained permissions ────────────────────────
const CUSTOM_ROLES = [
  {
    name: 'Stock Keeper',
    description: 'Products, stock levels, purchases and suppliers - no sales or finance',
    grants: /^(BACKEND:RETAIL:(PRODUCT|CATEGORY|BRAND|CURRENT_STOCK|STOCK_MOVEMENT|PURCHASE):|BACKEND:CRM:SUPPLIER:|BACKEND:FINANCE:ACCOUNT:LIST|BACKEND:SETTINGS:VALUE:READ|FRONTEND:UI:(PRODUCT|PURCHASE|STOCK|SUPPLIER):|FRONTEND:UI:MENU:DASHBOARD)/,
    user: { email: 'stock@peekmart.demo', username: 'sampath.stock', first_name: 'Sampath', last_name: 'Herath' },
    branch: 0,
  },
  {
    name: 'Accountant',
    description: 'Finance, reports and analytics - read-only access to sales and purchases',
    grants: /^(BACKEND:FINANCE:|BACKEND:OVERVIEW:|BACKEND:RETAIL:REPORT:|BACKEND:RETAIL:(SALES|PURCHASE|INSTALLMENT|PRODUCT|CATEGORY|BRAND|CURRENT_STOCK):(READ|LIST)|BACKEND:CRM:[A-Z]+:(READ|LIST)|BACKEND:SETTINGS:VALUE:READ|FRONTEND:UI:(FINANCE|REPORTS):|FRONTEND:UI:MENU:DASHBOARD)/,
    user: { email: 'accounts@peekmart.demo', username: 'nadeeka.accounts', first_name: 'Nadeeka', last_name: 'Gunawardena' },
    branch: 0,
  },
];

async function seedRoles({ businessId, branchIds }) {
  await as(OWNER_LOGIN.email, businessId);
  const perms = rowsOf(await api('GET', '/permissions?limit=500'));
  const roles = rowsOf(await api('GET', '/roles'));
  const users = rowsOf(await api('GET', '/users?limit=100'));
  for (const r of CUSTOM_ROLES) {
    let role = roles.find((x) => x.name === r.name);
    if (!role) role = dataOf(await api('POST', '/roles', { name: r.name, description: r.description }));
    await api('POST', `/roles/${idOf(role)}/permissions`, { permission_ids: perms.filter((p) => r.grants.test(p.permission_code)).map(idOf) });
    let user = users.find((u) => u.email === r.user.email);
    if (!user) user = dataOf(await api('POST', '/users', { ...r.user, password: DEMO_PASSWORD, business_uuid: businessId }));
    const done = await api('POST', '/user-roles', { userId: idOf(user), roleId: idOf(role), branchId: branchIds[r.branch] }, { allowFail: true });
    if (done.__error && done.status !== 409) log(`assign ${r.name} failed: ${done.message}`);
  }
  log(`custom roles: Cashier, ${CUSTOM_ROLES.map((r) => r.name).join(', ')}`);
}

// ─── settings ───────────────────────────────────────────────────────────────
// Deliberate choices for the demo business; every other setting is saved at its default.
const SETTINGS = {
  receipt_footer_text: 'Thank you for shopping at PeekMart! Exchanges within 7 days with this receipt.',
  max_discount_percentage: 25,
  require_supplier_on_purchase: true,
  low_stock_threshold: 15,
  credit_grace_period_days: 3,
  default_interest_rate: 12,
  early_settlement_discount: 2,
  high_value_sale_threshold: 100000,
  overdraft_alert_threshold: 250000,
};

async function seedSettings({ businessId }) {
  const [[have]] = await db.sql(`SELECT count(*) FROM business_setting WHERE business_id = '${businessId}'`, CORE_SYSTEM);
  const defs = await db.sql('SELECT uuid, key, default_value, is_business_level, is_user_level FROM settings WHERE deleted_at IS NULL', CORE_SYSTEM);
  if (+have > 0) return;
  await as(OWNER_LOGIN.email, businessId);
  let n = 0;
  for (const [setting_uuid, key, def, business, user] of defs) {
    const level = business === 't' ? 'business' : user === 't' ? 'user' : null;
    if (level && (await tolerant(`setting ${key}`, 'PATCH', `/settings/${level}`, { setting_uuid, value: String(SETTINGS[key] ?? def) }))) n++;
  }
  log(`settings saved: ${n} of ${defs.length}`);
}

async function seedCustomerDisplays({ businessId, branchIds }) {
  for (const [i, branchId] of branchIds.entries()) {
    await as(OWNER_LOGIN.email, businessId, branchId);
    const current = dataOf(await api('GET', `/customer-display/branch/${branchId}`));
    if (current.config?.branding_image_url) continue;
    const base = `/customer-display/branch/${branchId}`;
    await tolerant('display branding', 'POST', `${base}/branding-image`, upload('image', `branding-${['colombo', 'kandy', 'jaffna'][i]}.png`));
    for (const promo of ['promo-loyalty.png', 'promo-installments.png', 'promo-fresh.png']) await tolerant('display promotion', 'POST', `${base}/promotions`, upload('image', promo));
    await tolerant('display interval', 'PATCH', `${base}/interval`, { carousel_interval_ms: 6000 });
    await tolerant('display enable', 'PATCH', `${base}/enabled`, { enabled: true });
  }
  log('customer displays ready');
}

// ─── subscription billing ───────────────────────────────────────────────────
async function seedBilling({ businessId }, days) {
  await as(DEMO_ADMIN.email);
  const [sub] = await db.sql(`SELECT uuid, start_date FROM subscription WHERE business_id = '${businessId}' AND status = 'active' ORDER BY created_at LIMIT 1`, CORE_SYSTEM);
  if (!sub) return;
  const cards = rowsOf(await api('GET', `/cards?business_id=${businessId}`));
  let card = cards[0];
  if (!card) {
    const r = await tolerant('card', 'POST', '/cards', {
      business_id: businessId, card_holder_name: 'Kumar Rajapakse', last_four_digits: '4242', brand: 'visa', expiry_month: 8,
      expiry_year: new Date().getFullYear() + 3, provider_token: 'tok_demo_not_a_real_card', payment_provider: 'internal', is_default: true,
    });
    card = r && dataOf(r);
  }
  const paid = new Set((await db.sql(`SELECT invoice_number FROM payment WHERE business_id = '${businessId}'`, CORE_SYSTEM)).map((r) => r[0]));
  const first = new Date(`${sub[1]}T04:30:00Z`);
  let next = first;
  let n = 0;
  for (let m = 0; next.getTime() < Date.now(); m++) {
    const invoice = `INV-${day(next.getTime()).slice(0, 7).replace('-', '')}-${String(m + 1).padStart(3, '0')}`;
    if (!paid.has(invoice)) {
      if (await tolerant('subscription payment', 'POST', '/payments', {
        business_id: businessId, subscription_uuid: sub[0], amount: 14900, payment_method: 'card', payment_provider: 'internal',
        payment_date: next.toISOString(), invoice_number: invoice, card_uuid: card && idOf(card),
      })) n++;
    }
    next = new Date(first);
    next.setUTCMonth(first.getUTCMonth() + m + 1);
  }
  await db.sql(`
    UPDATE subscription SET next_billing_date = '${day(next.getTime())}' WHERE uuid = '${sub[0]}';
    UPDATE payment SET created_at = payment_date, updated_at = payment_date WHERE business_id = '${businessId}' AND payment_method = 'card'`, CORE_SYSTEM);
  log(`subscription payments: ${n} new, next billing ${day(next.getTime())}`);
}

// ─── other tenants (platform screens only; they have no trading data) ───────
const TENANTS = [
  {
    business: { name: 'GreenLeaf Organics', legal_name: 'GreenLeaf Organics (Pvt) Ltd', city: 'Galle', address_line_1: '22 Lighthouse Street', email: 'hello@greenleaf.demo', phone: '+94912000400' },
    owner: { email: 'owner@greenleaf.demo', username: 'harini.owner', first_name: 'Harini', last_name: 'Weerasinghe' },
    plan: 'Starter', status: 'pending',
  },
  {
    business: { name: 'CityTech Electronics', legal_name: 'CityTech Electronics (Pvt) Ltd', city: 'Negombo', address_line_1: '77 Beach Road', email: 'hello@citytech.demo', phone: '+94312000500' },
    owner: { email: 'owner@citytech.demo', username: 'sajith.owner', first_name: 'Sajith', last_name: 'Ekanayake' },
    plan: 'Starter', status: 'active',
  },
];

async function seedTenants() {
  await as(DEMO_ADMIN.email);
  const businesses = rowsOf(await api('GET', '/businesses'));
  const plans = rowsOf(await api('GET', '/subscription-plans'));
  const ownerRole = rowsOf(await api('GET', '/roles')).find((r) => r.role_type === 'owner');
  for (const t of TENANTS) {
    if (businesses.some((b) => b.name === t.business.name)) continue;
    await as(DEMO_ADMIN.email);
    const biz = dataOf(await api('POST', '/businesses', { ...t.business, default_currency: 'LKR', financial_year_start: `${new Date().getFullYear()}-04-01`, country: 'Sri Lanka' }));
    const id = idOf(biz);
    await api('POST', '/branches', { name: `${t.business.city} Store`, branch_type: 'main_branch', business_uuid: id, city: t.business.city, address_line_1: t.business.address_line_1, phone: t.business.phone, email: t.business.email, country: 'Sri Lanka' });
    const user = dataOf(await api('POST', '/users', { ...t.owner, password: DEMO_PASSWORD, business_uuid: id }));
    await api('POST', '/user-roles', { userId: idOf(user), roleId: idOf(ownerRole), business_uuid: id });
    const plan = plans.find((p) => p.name === t.plan);
    if (t.status === 'active') {
      await tolerant('tenant subscription', 'POST', '/subscriptions', { business_id: id, subscription_plan_uuid: idOf(plan), start_date: day(Date.now() - 12 * DAY), currency_code: 'LKR', price_at_subscription: 4900 });
    } else {
      // waiting in the bank-transfer review queue
      await as(t.owner.email, id);
      await tolerant('bank transfer', 'POST', '/bank-transfer/submit', upload('receipt', 'demo-bank-slip.png', { business_id: id, subscription_plan_uuid: idOf(plan), bank_reference: 'DEMO-REF-20418', payer_name: t.business.legal_name, amount: 4900, currency_code: 'LKR' }));
    }
    log(`tenant ${t.business.name} (${t.status})`);
  }
}

// ─── notifications ──────────────────────────────────────────────────────────
const N = (title, body, type, priority) => ({ title, body, type, contextType: type, priority });
async function seedNotifications({ businessId, branchIds }) {
  const [[have]] = await db.sql('SELECT count(*) FROM push_notifications WHERE title = \'Daily summary ready\'', NOTIFICATION);
  if (+have > 0) return;
  const delivered = async () => +(await db.sql("SELECT count(*) FROM push_notifications WHERE status = 'delivered'", NOTIFICATION))[0][0];
  const before = await delivered();
  const users = Object.fromEntries(await db.sql('SELECT email, uuid FROM users WHERE deleted_at IS NULL', CORE_SYSTEM));
  const rs = (v) => `Rs ${Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  // Messages quote real records, so a demo can click through and find them
  const q = async (text) => (await db.sql(text))[0] || [];
  const overdue = await q("SELECT credit_code, amount, CURRENT_DATE - due_date FROM credits WHERE credit_type = 'receivable' AND status <> 'settled' AND due_date < CURRENT_DATE ORDER BY amount DESC LIMIT 1");
  const big = await q("SELECT sales_no, total_amount FROM sales WHERE status = 'completed' ORDER BY (sold_at > now() - interval '7 days') DESC, total_amount DESC LIMIT 1");
  const po = await q("SELECT purchase_no, total_amount FROM purchases WHERE status = 'received' ORDER BY purchased_at DESC LIMIT 1");
  const hp = await q("SELECT c.contract_code, cu.name, p.amount, CURRENT_DATE - p.due_date FROM installment_payments p JOIN installment_contracts c ON c.uuid = p.contract_uuid JOIN customers cu ON cu.uuid = c.customer_uuid WHERE p.status = 'pending' AND c.status = 'active' AND p.due_date < CURRENT_DATE ORDER BY p.due_date LIMIT 1");
  const shared = [
    N('Daily summary ready', "Yesterday's sales, profit and stock figures are ready on the dashboard.", 'SYSTEM', 'INFO'),
    po[0] && N('Purchase received', `Purchase order ${po[0]} (${rs(po[1])}) was received into stock.`, 'INVENTORY', 'INFO'),
    big[0] && N('High-value sale', `Sale ${big[0]} for ${rs(big[1])} was completed.`, 'ORDER', 'HIGH'),
    hp[0] && N('Installment overdue', `${hp[1]}'s payment of ${rs(hp[2])} on ${hp[0]} is ${hp[3]} day(s) overdue.`, 'FINANCE', 'CRITICAL'),
    overdue[0] && N('Credit overdue', `Credit ${overdue[0]} of ${rs(overdue[1])} is ${overdue[2]} day(s) overdue. Please follow up.`, 'FINANCE', 'CRITICAL'),
    N('Purchase return needs approval', 'A return to a supplier is waiting for your decision.', 'INVENTORY', 'WARNING'),
    N('Stock adjustment needs approval', 'A stock count difference is waiting for your decision.', 'INVENTORY', 'WARNING'),
  ].filter(Boolean);

  const plan = [[OWNER_LOGIN.email, [N('Payment successful', 'Your monthly subscription payment of LKR 14,900 was received.', 'SYSTEM', 'INFO'), ...shared]]];
  for (const s of STAFF.filter((x) => x.role === 'branch_manager')) {
    const [name, qty] = await q(`SELECT p.name, SUM(c.available_quantity)::int FROM current_stocks c JOIN products p ON p.uuid = c.product_uuid WHERE c.branch_id = '${branchIds[s.branch]}' GROUP BY p.uuid, p.name ORDER BY 2 LIMIT 1`);
    plan.push([s.email, [shared[0], N('Low stock', `${name}: only ${qty} left. Please reorder.`, 'INVENTORY', 'WARNING'), shared[shared.length - 1]]]);
  }
  for (const s of STAFF.filter((x) => x.cashierBranch !== undefined)) {
    plan.push([s.email, [N('Welcome to PeekERP', 'Your cashier account is ready. Open Sales to start billing.', 'USER', 'INFO'), N('New promotion', 'Installment offers are now shown on the customer display.', 'SYSTEM', 'INFO')]]);
  }
  for (const email of [DEMO_ADMIN.email, 'admin@peekmart.demo']) {
    plan.push([email, [N('New business registered', 'CityTech Electronics joined on the Starter plan.', 'SYSTEM', 'INFO'), N('Bank transfer submitted', 'GreenLeaf Organics submitted a bank transfer for review.', 'FINANCE', 'WARNING')]]);
  }

  await as(OWNER_LOGIN.email, businessId);
  let n = 0;
  for (const [email, list] of plan) {
    for (const meta of list) {
      if (await tolerant('notification', 'POST', '/notifications/send', { title: meta.title, message: meta.body, channels: ['push'], target: { user_uuid: users[email] }, meta })) n++;
    }
  }
  // the queue delivers in the background
  for (let i = 0; i < 40; i++) {
    if ((await delivered()) >= before + n) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  // spread over the last days; the older half has been read
  await db.sql(`
    UPDATE push_notifications t SET created_at = r.ts, updated_at = r.ts, delivered_at = r.ts,
           status = CASE WHEN r.n * 2 <= r.c THEN 'read'::enum_push_notifications_status ELSE t.status END,
           read_at = CASE WHEN r.n * 2 <= r.c THEN r.ts + interval '1 hour' END
      FROM (SELECT uuid, n, c, now() - (c - n) * interval '9 hours' - interval '20 minutes' AS ts
              FROM (SELECT uuid, row_number() OVER (PARTITION BY user_id ORDER BY created_at, uuid) n,
                           count(*) OVER (PARTITION BY user_id) c FROM push_notifications) x) r
     WHERE r.uuid = t.uuid`, NOTIFICATION);
  log(`notifications: ${n}`);
}

/** The accounts existed before the trading history started. */
async function alignDates({ businessId }, days) {
  const joined = db.ts(Date.now() - (days + 5) * DAY);
  const [[first]] = await db.sql('SELECT min(sold_at) FROM sales');
  const before = `LEAST(created_at, '${first}'::timestamptz - interval '5 days')`;
  await db.sql(`
    UPDATE business SET created_at = ${before} WHERE uuid = '${businessId}';
    UPDATE branches SET created_at = ${before} WHERE business_uuid = '${businessId}';
    UPDATE users SET created_at = ${before} WHERE business_uuid = '${businessId}' OR email IN ('${SYSTEM_LOGIN.email}', '${DEMO_ADMIN.email}', 'admin@peekmart.demo');
    UPDATE subscription SET created_at = LEAST(created_at, start_date::timestamptz);
    UPDATE subscription_plan SET created_at = LEAST(created_at, ${joined})`, CORE_SYSTEM);
}

async function phasePlatform(setup, days) {
  await seedRoles(setup);
  await seedSettings(setup);
  await seedCustomerDisplays(setup);
  await seedBilling(setup, days);
  await seedTenants();
  await seedNotifications(setup);
  await alignDates(setup, days);
}

module.exports = { phasePlatform };
