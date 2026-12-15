'use strict';
/**
 * Business, branches, staff, roles, subscription and settings of the test supermarket,
 * created through the API so passwords, permissions and audit rows are the app's own.
 * Every step checks what exists first, so it is safe to re-run.
 */
const { SYSTEM_LOGIN, DEMO_PASSWORD: PASSWORD, api, rowsOf, dataOf, idOf, login, ctx, log } = require('../demo-data');
const { CASHIER_PERMISSIONS } = require('../../../peek_erp_system_backend/apps/core-system/src/modules/rbac/constants/role-matrix');
const db = require('../demo-data-db');

const DOMAIN = 'harvestlane.demo';
const BUSINESS = {
  name: 'Harvest Lane Supermarket', legal_name: 'Harvest Lane Retail (Private) Limited', default_currency: 'LKR',
  financial_year_start: '2026-04-01', country: 'Sri Lanka', address_line_1: '210 Baseline Road', city: 'Colombo',
  email: `hello@${DOMAIN}`, phone: '+94112555100',
};
const BRANCHES = [
  { name: 'Colombo Main', branch_type: 'main_branch', city: 'Colombo', address_line_1: '210 Baseline Road', phone: '+94112555101' },
  { name: 'Negombo', branch_type: 'sub_branch', city: 'Negombo', address_line_1: '64 Lewis Place', phone: '+94312555102' },
  { name: 'Galle', branch_type: 'sub_branch', city: 'Galle', address_line_1: '31 Matara Road', phone: '+94912555103' },
];
const u = (key, first_name, last_name, role, branch) => ({ key, email: `${key}@${DOMAIN}`, username: `hl.${key.replace(/[^a-z0-9]/g, '.')}`, first_name, last_name, role, branch });
const STAFF = [
  u('owner', 'Asanka', 'Weerakoon', 'owner'),
  u('colombo.manager', 'Roshan', 'Gamage', 'branch_manager', 0),
  u('negombo.manager', 'Shirani', 'Costa', 'branch_manager', 1),
  u('galle.manager', 'Farhan', 'Cader', 'branch_manager', 2),
  u('stock', 'Janaka', 'Liyanage', 'Stock Keeper', 0),
  u('accounts', 'Thilini', 'Amarasekara', 'Accountant', 0),
  ...[['Nuwan', 'Pathirana'], ['Sewwandi', 'Karunaratne'], ['Ishan', 'Marasinghe'], ['Rifka', 'Nizam'], ['Chathura', 'Alwis'], ['Menaka', 'Sundaram']]
    .map(([f, l], i) => u(`colombo.cashier${i + 1}`, f, l, 'Cashier', 0)),
  ...[['Dulani', 'Appuhamy'], ['Pasan', 'Wickrama'], ['Jerome', 'Mendis'], ['Nilmini', 'Soysa']]
    .map(([f, l], i) => u(`negombo.cashier${i + 1}`, f, l, 'Cashier', 1)),
  ...[['Hashini', 'Abeywardena'], ['Imran', 'Saleem'], ['Lakmal', 'Vithanage']]
    .map(([f, l], i) => u(`galle.cashier${i + 1}`, f, l, 'Cashier', 2)),
];
const ROLES = {
  Cashier: ['POS cashier: sales, customers, stock lookup', (c) => CASHIER_PERMISSIONS.includes(c)],
  'Stock Keeper': ['Products, stock, purchases and suppliers', (c) => /^(BACKEND:AI:ASSISTANT:|BACKEND:RETAIL:(PRODUCT|CATEGORY|BRAND|CURRENT_STOCK|STOCK_MOVEMENT|PURCHASE):|BACKEND:CRM:SUPPLIER:|BACKEND:FINANCE:ACCOUNT:LIST|BACKEND:SETTINGS:VALUE:READ|FRONTEND:UI:(PRODUCT|PURCHASE|STOCK|SUPPLIER):|FRONTEND:UI:MENU:DASHBOARD)/.test(c)],
  Accountant: ['Finance, reports and analytics', (c) => /^(BACKEND:AI:ASSISTANT:|BACKEND:FINANCE:|BACKEND:OVERVIEW:|BACKEND:RETAIL:REPORT:|BACKEND:RETAIL:(SALES|PURCHASE|INSTALLMENT|PRODUCT|CATEGORY|BRAND|CURRENT_STOCK):(READ|LIST)|BACKEND:CRM:[A-Z]+:(READ|LIST)|BACKEND:SETTINGS:VALUE:READ|FRONTEND:UI:(FINANCE|REPORTS):|FRONTEND:UI:MENU:DASHBOARD)/.test(c)],
};
const SETTINGS = { receipt_footer_text: 'Thank you for shopping at Harvest Lane! Exchanges within 7 days with this receipt.', credit_grace_period_days: 3, default_interest_rate: 12, high_value_sale_threshold: 100000 };

async function assign(userId, roleId, extra) {
  const r = await api('POST', '/user-roles', { userId, roleId, ...extra }, { allowFail: true });
  if (r.__error && r.status !== 409) throw new Error(`assign role failed: ${r.status} ${r.message}`);
}

async function setup(startDate) {
  await login(SYSTEM_LOGIN);
  const roleByType = Object.fromEntries(rowsOf(await api('GET', '/roles')).map((r) => [r.role_type, r]));
  const superAdmin = { email: `platform@${DOMAIN}`, username: 'hl.platform', first_name: 'Platform', last_name: 'Admin' };
  let admin = rowsOf(await api('GET', '/users?limit=100')).find((x) => x.email === superAdmin.email);
  if (!admin) admin = dataOf(await api('POST', '/users', { ...superAdmin, password: PASSWORD }));
  await assign(idOf(admin), idOf(roleByType.super_admin));

  await login({ email: superAdmin.email, password: PASSWORD });
  let biz = rowsOf(await api('GET', '/businesses')).find((b) => b.name === BUSINESS.name);
  if (!biz) biz = dataOf(await api('POST', '/businesses', BUSINESS));
  const businessId = idOf(biz);
  const have = rowsOf(await api('GET', `/branches?business_uuid=${businessId}`));
  const branchIds = [];
  for (const b of BRANCHES) {
    const br = have.find((x) => x.name === b.name) || dataOf(await api('POST', '/branches', { ...b, business_uuid: businessId, country: 'Sri Lanka', email: `${b.city.toLowerCase()}@${DOMAIN}` }));
    branchIds.push(idOf(br));
  }

  // business users are blocked without a subscription, so this comes before any owner call
  const plans = rowsOf(await api('GET', '/subscription-plans'));
  const plan = plans.find((p) => p.name === 'Business') || dataOf(await api('POST', '/subscription-plans', { name: 'Business', plan_type: 'paid', billing_cycle: 'monthly', price: 14900, description: 'Up to 5 branches, 25 users', currency_code: 'LKR', is_active: true }));
  if (!rowsOf(await api('GET', `/subscriptions?business_id=${businessId}`)).length) {
    await api('POST', '/subscriptions', { business_id: businessId, subscription_plan_uuid: idOf(plan), start_date: startDate, currency_code: 'LKR', price_at_subscription: 14900, status: 'active' });
  }

  await login(SYSTEM_LOGIN);
  const users = rowsOf(await api('GET', '/users?limit=100'));
  const staff = {};
  for (const s of STAFF) {
    const found = users.find((x) => x.email === s.email) || dataOf(await api('POST', '/users', { email: s.email, username: s.username, first_name: s.first_name, last_name: s.last_name, password: PASSWORD, business_uuid: businessId }));
    staff[s.key] = idOf(found);
    if (roleByType[s.role]) await assign(staff[s.key], idOf(roleByType[s.role]), { ...(s.branch !== undefined ? { branchId: branchIds[s.branch] } : {}), business_uuid: businessId });
  }

  // custom roles are created and granted by the owner, as a business would
  await login({ email: `owner@${DOMAIN}`, password: PASSWORD });
  ctx.businessId = businessId;
  const perms = rowsOf(await api('GET', '/permissions?limit=500'));
  const roles = rowsOf(await api('GET', '/roles'));
  for (const [name, [description, grants]] of Object.entries(ROLES)) {
    const role = roles.find((r) => r.name === name) || dataOf(await api('POST', '/roles', { name, description }));
    await api('POST', `/roles/${idOf(role)}/permissions`, { permission_ids: perms.filter((p) => grants(p.permission_code)).map(idOf) });
    for (const s of STAFF.filter((x) => x.role === name)) await assign(staff[s.key], idOf(role), { branchId: branchIds[s.branch] });
  }

  const [[saved]] = await db.sql(`SELECT count(*) FROM business_setting WHERE business_id = '${businessId}'`, db.CORE_SYSTEM);
  if (+saved === 0) {
    for (const [uuid, key, def, isBusiness] of await db.sql('SELECT uuid, key, default_value, is_business_level FROM settings WHERE deleted_at IS NULL', db.CORE_SYSTEM)) {
      if (isBusiness !== 't') continue;
      const r = await api('PATCH', '/settings/business', { setting_uuid: uuid, value: String(SETTINGS[key] ?? def) }, { allowFail: true });
      if (r.__error) log(`setting ${key} skipped: ${r.message}`);
    }
  }
  // the accounts existed before trading started
  const before = `'${startDate}'::timestamptz - interval '30 days'`;
  await db.sql(`
    UPDATE business SET created_at = LEAST(created_at, ${before}) WHERE uuid = '${businessId}';
    UPDATE branches SET created_at = LEAST(created_at, ${before}) WHERE business_uuid = '${businessId}';
    UPDATE users SET created_at = LEAST(created_at, ${before}) WHERE business_uuid = '${businessId}'`, db.CORE_SYSTEM);
  log(`setup ready: ${BUSINESS.name}, ${branchIds.length} branches, ${STAFF.length} staff`);
  return { businessId, branchIds, staff };
}

module.exports = { setup, STAFF, BRANCHES, BUSINESS, DOMAIN, PASSWORD };
