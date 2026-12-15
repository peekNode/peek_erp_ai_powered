#!/usr/bin/env node
/**
 * PeekERP client-demo data seeder.
 *
 * Creates a realistic retail business through the public API (via the gateway),
 * so stock levels, stock movements, finance entries and daily analytics are all
 * produced by the system's own business logic. Sales and purchases are back-dated
 * across the last DAYS days to give the dashboards real history. The API stamps
 * ledger rows with the current time, so each simulated day is moved to its own date
 * through psql in the postgres container (see demo-data-db.js).
 *
 * Usage (stack running):  node docker/seed/demo-data.js [--phase=all|setup|master|history]
 * Safe to re-run: history continues from the day after the last sale, so running it
 * again before a demo tops the data up to "now".
 * Env: API (default http://localhost:8000/api/v1), DAYS (default 365), SEED (default 42)
 *
 * All names, companies and contact details are fictional.
 */
'use strict';

const API = process.env.API || 'http://localhost:8000/api/v1';
const DAYS = parseInt(process.env.DAYS || '365', 10);
const PHASE = (process.argv.find((a) => a.startsWith('--phase=')) || '--phase=all').split('=')[1];

const SYSTEM_LOGIN = { email: 'system@internal.local', password: 'sYst3m!B00tStr4p2026' };
const DEMO_PASSWORD = 'Demo@12345';
const DEMO_ADMIN = {
  email: 'demo@peekerp.local',
  username: 'demo.admin',
  first_name: 'Nimal',
  last_name: 'Perera',
};
const BUSINESS_NAME = 'PeekMart Supermarket';
// Business operations are run by the business, not the platform account
const OWNER_LOGIN = { email: 'owner@peekmart.demo', password: DEMO_PASSWORD };
// Same POS permission set the backend documents for the demo "Cashier" custom role
const { CASHIER_PERMISSIONS } = require('../../peek_erp_system_backend/apps/core-system/src/modules/rbac/constants/role-matrix');

// ─── deterministic random ───────────────────────────────────────────────────
let seed = parseInt(process.env.SEED || '42', 10);
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const round2 = (n) => Math.round(n * 100) / 100;

// ─── HTTP ───────────────────────────────────────────────────────────────────
const ctx = { token: null, businessId: null, branchId: null, creds: null, tokenAt: 0 };
const TOKEN_MAX_AGE = 10 * 60000; // access tokens last 15 minutes
const sessions = new Map(); // email -> { token, at }

async function api(method, path, body, { headers = {}, allowFail = false } = {}) {
  if (ctx.creds && ctx.token && Date.now() - ctx.tokenAt > TOKEN_MAX_AGE) await login(ctx.creds);
  const isForm = body instanceof FormData; // fetch sets the multipart header itself
  const h = { ...(isForm ? {} : { 'content-type': 'application/json' }), ...headers };
  if (ctx.token) h.authorization = `Bearer ${ctx.token}`;
  if (ctx.businessId && !h['x-business-id']) h['x-business-id'] = ctx.businessId;
  if (ctx.branchId && !h['x-branch-id']) h['x-branch-id'] = ctx.branchId;
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: h,
        body: body === undefined || isForm ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
      });
    } catch (e) {
      if (attempt < 3) continue;
      throw new Error(`${method} ${path}: ${e.message}`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text.slice(0, 300) };
    }
    if (res.ok) return json;
    if (res.status >= 500 && attempt < 3) continue;
    if (allowFail) return { __error: true, status: res.status, ...json };
    const msg = json.message || json.error?.message || json.raw || '';
    throw new Error(`${method} ${path} -> ${res.status} ${msg} ${JSON.stringify(json.error?.details || json.details || '')}`.slice(0, 600));
  }
}

/** Finds the array in the various list response shapes used across services. */
function rowsOf(json) {
  const d = json?.data ?? json;
  if (Array.isArray(d)) return d;
  for (const k of ['rows', 'items', 'data', 'results', 'users', 'records', 'list']) {
    if (Array.isArray(d?.[k])) return d[k];
  }
  if (d && typeof d === 'object') {
    const arr = Object.values(d).find(Array.isArray);
    if (arr) return arr;
  }
  return [];
}
const dataOf = (json) => json?.data ?? json;
const idOf = (o) => o?.uuid || o?.id;

async function login(creds) {
  ctx.token = null;
  const r = await api('POST', '/auth/login', creds);
  ctx.token = dataOf(r).access_token;
  ctx.creds = creds;
  ctx.tokenAt = Date.now();
  sessions.set(creds.email, { token: ctx.token, at: ctx.tokenAt });
}

/** Switch to a demo user, reusing their session while it is still fresh. */
async function actAs(email) {
  if (ctx.creds?.email === email && ctx.token) return;
  const creds = { email, password: DEMO_PASSWORD };
  const s = sessions.get(email);
  if (!s || Date.now() - s.at > TOKEN_MAX_AGE) return login(creds);
  Object.assign(ctx, { token: s.token, tokenAt: s.at, creds });
}

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ─── PHASE 1: core-system setup ─────────────────────────────────────────────
const STAFF = [
  { email: 'owner@peekmart.demo', username: 'kumar.owner', first_name: 'Kumar', last_name: 'Rajapakse', role: 'owner' },
  { email: 'admin@peekmart.demo', username: 'shanthi.admin', first_name: 'Shanthi', last_name: 'Fernando', role: 'admin' },
  { email: 'colombo.manager@peekmart.demo', username: 'ruwan.manager', first_name: 'Ruwan', last_name: 'Silva', role: 'branch_manager', branch: 0 },
  { email: 'kandy.manager@peekmart.demo', username: 'dilani.manager', first_name: 'Dilani', last_name: 'Wijesinghe', role: 'branch_manager', branch: 1 },
  { email: 'jaffna.manager@peekmart.demo', username: 'tharsan.manager', first_name: 'Tharsan', last_name: 'Sivakumar', role: 'branch_manager', branch: 2 },
  // Cashiers get the business's custom "Cashier" role (created by the owner below)
  { email: 'cashier1@peekmart.demo', username: 'amali.cashier', first_name: 'Amali', last_name: 'Jayasuriya', role: null, cashierBranch: 0 },
  { email: 'cashier2@peekmart.demo', username: 'nirosh.cashier', first_name: 'Nirosh', last_name: 'Bandara', role: null, cashierBranch: 1 },
  { email: 'cashier3@peekmart.demo', username: 'kavitha.cashier', first_name: 'Kavitha', last_name: 'Selvaraj', role: null, cashierBranch: 2 },
];

const BRANCHES = [
  { name: 'Colombo Flagship', branch_type: 'main_branch', city: 'Colombo', address_line_1: '120 Galle Road, Colombo 03', phone: '+94112000101' },
  { name: 'Kandy City Centre', branch_type: 'sub_branch', city: 'Kandy', address_line_1: '45 Dalada Veediya', phone: '+94812000202' },
  { name: 'Jaffna Town', branch_type: 'sub_branch', city: 'Jaffna', address_line_1: '18 Hospital Road', phone: '+94212000303' },
];

/**
 * Assigns a role; "already assigned" (409) is fine so re-runs are safe.
 * Business roles (owner / branch_manager / custom) carry the business they belong to.
 */
async function assignRole(userId, roleId, branchId, businessId) {
  const r = await api(
    'POST',
    '/user-roles',
    { userId, roleId, ...(branchId ? { branchId } : {}), ...(businessId ? { business_uuid: businessId } : {}) },
    { allowFail: true },
  );
  if (r.__error && r.status !== 409) throw new Error(`assign role failed: ${r.status} ${r.message}`);
}

async function phaseSetup() {
  await login(SYSTEM_LOGIN);
  const roles = rowsOf(await api('GET', '/roles'));
  const roleByType = Object.fromEntries(roles.map((r) => [r.role_type, r]));
  log(`roles: ${roles.map((r) => r.role_type).join(', ')}`);

  // Demo super admin (the account used to present the system)
  const users = rowsOf(await api('GET', '/users?limit=100'));
  let demo = users.find((u) => u.email === DEMO_ADMIN.email);
  if (!demo) {
    demo = dataOf(await api('POST', '/users', { ...DEMO_ADMIN, password: DEMO_PASSWORD }));
    log(`created demo super admin ${DEMO_ADMIN.email}`);
  }
  await assignRole(idOf(demo), idOf(roleByType.super_admin));

  // Business + branches (as the demo admin, so it is the creator)
  await login({ email: DEMO_ADMIN.email, password: DEMO_PASSWORD });
  const businesses = rowsOf(await api('GET', '/businesses'));
  let biz = businesses.find((b) => b.name === BUSINESS_NAME);
  if (!biz) {
    biz = dataOf(
      await api('POST', '/businesses', {
        name: BUSINESS_NAME,
        legal_name: 'PeekMart Retail (Private) Limited',
        default_currency: 'LKR',
        financial_year_start: '2026-04-01',
        country: 'Sri Lanka',
        address_line_1: '120 Galle Road',
        city: 'Colombo',
        email: 'hello@peekmart.demo',
        phone: '+94112000100',
      }),
    );
    log(`created business ${BUSINESS_NAME}`);
  }
  const businessId = idOf(biz);
  const existingBranches = rowsOf(await api('GET', `/branches?business_uuid=${businessId}`));
  const branchIds = [];
  for (const b of BRANCHES) {
    let br = existingBranches.find((x) => x.name === b.name);
    if (!br) {
      br = dataOf(await api('POST', '/branches', { ...b, business_uuid: businessId, country: 'Sri Lanka', email: `${b.city.toLowerCase()}@peekmart.demo` }));
      log(`created branch ${b.name}`);
    }
    branchIds.push(idOf(br));
  }

  // Staff users with roles
  await login(SYSTEM_LOGIN);
  const allUsers = rowsOf(await api('GET', '/users?limit=100'));
  for (const s of STAFF) {
    let u = allUsers.find((x) => x.email === s.email);
    if (!u) {
      // Business staff belong to the business; the platform "admin" helper does not
      const business_uuid = s.role === 'admin' ? undefined : businessId;
      u = dataOf(await api('POST', '/users', { email: s.email, username: s.username, first_name: s.first_name, last_name: s.last_name, password: DEMO_PASSWORD, business_uuid }));
    }
    if (s.role) {
      const businessRole = s.role === 'owner' || s.role === 'branch_manager';
      await assignRole(
        idOf(u),
        idOf(roleByType[s.role]),
        s.branch !== undefined ? branchIds[s.branch] : undefined,
        businessRole ? businessId : undefined,
      );
    }
  }
  log(`staff users: ${STAFF.length}`);

  // Subscription plans + an active subscription for the business. The gateway blocks
  // business users without one, so this must come before any owner call.
  const plans = rowsOf(await api('GET', '/subscription-plans'));
  const wanted = [
    { name: 'Starter', plan_type: 'paid', billing_cycle: 'monthly', price: 4900, description: '1 branch, 3 users, core POS and inventory' },
    { name: 'Business', plan_type: 'paid', billing_cycle: 'monthly', price: 14900, description: 'Up to 5 branches, 25 users, analytics and installments' },
    { name: 'Enterprise', plan_type: 'enterprise', billing_cycle: 'yearly', price: 450000, description: 'Unlimited branches and users, priority support' },
  ];
  const planIds = {};
  for (const p of wanted) {
    let plan = plans.find((x) => x.name === p.name);
    if (!plan) plan = dataOf(await api('POST', '/subscription-plans', { ...p, currency_code: 'LKR', is_active: true }, { allowFail: true }));
    planIds[p.name] = idOf(plan);
  }
  const subs = rowsOf(await api('GET', `/subscriptions?business_id=${businessId}`, undefined, { allowFail: true }));
  if (!subs.length && planIds.Business) {
    const start = new Date(Date.now() - (DAYS + 2) * 86400000).toISOString().slice(0, 10);
    const r = await api('POST', '/subscriptions', {
      business_id: businessId,
      subscription_plan_uuid: planIds.Business,
      start_date: start,
      currency_code: 'LKR',
      price_at_subscription: 14900,
      status: 'active',
    }, { allowFail: true });
    log(r.__error ? `subscription not created: ${r.message}` : 'active "Business" subscription created');
  }

  // Cashier custom role — created and granted by the owner, as a business would
  await login(OWNER_LOGIN);
  ctx.businessId = businessId;
  const ownerRoles = rowsOf(await api('GET', '/roles'));
  let cashierRole = ownerRoles.find((r) => r.role_type === 'custom' && r.name === 'Cashier');
  if (!cashierRole) {
    cashierRole = dataOf(await api('POST', '/roles', { name: 'Cashier', description: 'POS cashier: sales, customers, stock lookup' }));
    log('created custom role Cashier');
  }
  const perms = rowsOf(await api('GET', '/permissions?limit=500'));
  const permIds = perms.filter((p) => CASHIER_PERMISSIONS.includes(p.permission_code)).map(idOf);
  await api('POST', `/roles/${idOf(cashierRole)}/permissions`, { permission_ids: permIds });
  const businessUsers = rowsOf(await api('GET', '/users?limit=100'));
  for (const s of STAFF.filter((x) => x.cashierBranch !== undefined)) {
    const u = businessUsers.find((x) => x.email === s.email);
    if (u) await assignRole(idOf(u), idOf(cashierRole), branchIds[s.cashierBranch]);
  }
  log('cashiers assigned to the Cashier role');
  ctx.businessId = null;

  return { businessId, branchIds };
}

module.exports = { STAFF, BRANCHES, SYSTEM_LOGIN, DEMO_ADMIN, DEMO_PASSWORD, OWNER_LOGIN, api, rowsOf, dataOf, idOf, login, actAs, ctx, rand, int, pick, chance, round2, log };

async function main() {
  const t0 = Date.now();
  const setup = await phaseSetup();
  log('setup done', JSON.stringify(setup));
  if (PHASE === 'setup') return;
  const { phaseMaster, phaseHistory } = require('./demo-data-business');
  const { phasePlatform } = require('./demo-data-platform');
  const db = require('./demo-data-db');
  // Business data is created by the owner (platform accounts can't run business operations)
  await login(OWNER_LOGIN);
  ctx.businessId = setup.businessId;
  await db.begin();
  const master = await phaseMaster(setup, DAYS);
  if (PHASE !== 'master') {
    await phaseHistory(setup, master, DAYS);
    await phasePlatform(setup, DAYS);
  }
  await db.end();
  log(`finished in ${Math.round((Date.now() - t0) / 1000)}s`);
}

if (require.main === module) {
  main().catch((e) => {
    console.error('SEED FAILED:', e.message);
    process.exit(1);
  });
}
