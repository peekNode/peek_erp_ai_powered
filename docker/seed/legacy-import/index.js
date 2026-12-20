#!/usr/bin/env node
'use strict';
/**
 * Moves a shop from the old PeekERP (Django, one PostgreSQL database) into this app.
 * See README.md in this folder.
 *
 *   node docker/seed/legacy-import/index.js path/to/peek_erp.dump
 *
 * Needs a fresh app: roles, permissions and settings exist, but no business data yet.
 * Creates only the super admin, the owner, the business and its branch; everything else
 * is the old shop's own data. All business rows load in one transaction: all or nothing.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const { api, rowsOf, dataOf, idOf, login, ctx, log } = require('../demo-data');
const db = require('../demo-data-db');

const ROOT = path.resolve(__dirname, '../../..');
const LEGACY = 'legacy_import';
const TZ = 5.5 * 3600000; // Sri Lanka
const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);
const need = (k) => {
  const v = env(k);
  if (!v) throw new Error(`Set ${k}: see docker/seed/legacy-import/README.md`);
  return v;
};
const optional = (key, k) => (env(k) ? { [key]: env(k) } : {});
const password = () => `${crypto.randomBytes(12).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 12)}@7aA`;

const CONFIG = {
  business: {
    name: need('BUSINESS_NAME'),
    legal_name: env('BUSINESS_LEGAL_NAME', env('BUSINESS_NAME')),
    default_currency: 'LKR',
    financial_year_start: env('FINANCIAL_YEAR_START', '2025-04-01'),
    country: 'Sri Lanka',
    ...optional('address_line_1', 'BUSINESS_ADDRESS'),
    ...optional('city', 'BUSINESS_CITY'),
    ...optional('phone', 'BUSINESS_PHONE'),
    ...optional('email', 'BUSINESS_EMAIL'),
  },
  system: { email: env('SYSTEM_EMAIL', 'system@internal.local'), password: env('SYSTEM_PASSWORD', 'sYst3m!B00tStr4p2026') },
  superAdmin: { email: need('SUPER_ADMIN_EMAIL'), username: env('SUPER_ADMIN_USERNAME', 'admin'), first_name: env('SUPER_ADMIN_FIRST_NAME', 'Super'), last_name: env('SUPER_ADMIN_LAST_NAME', 'Admin'), password: env('SUPER_ADMIN_PASSWORD') },
  owner: { email: need('OWNER_EMAIL'), username: env('OWNER_USERNAME', 'owner'), first_name: env('OWNER_FIRST_NAME', 'Shop'), last_name: env('OWNER_LAST_NAME', 'Owner'), ...optional('phone', 'OWNER_PHONE'), password: env('OWNER_PASSWORD') },
  plan: env('PLAN', 'Enterprise'),
  subscriptionEnd: env('SUBSCRIPTION_END', new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)),
};

// ─── helpers ─────────────────────────────────────────────────────────────────
const r2 = (n) => Math.round(n * 100) / 100;
const dateOf = (t) => new Date(Date.parse(t) + TZ).toISOString().slice(0, 10);
const iso = (ms) => new Date(ms).toISOString();
const num = (v) => (v === null || v === undefined ? null : Number(v));
const cell = (v) => (v === null || v === undefined ? '\\N' : v === true ? 't' : v === false ? 'f' : String(v).replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r'));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (s) => (s === null || s === undefined ? null : String(s).trim() || null);

/** Old ids are PREFIX-0001 or PREFIX-0000000000000002: keep the number, new prefix. */
function numberer(prefix, pad = 4) {
  const used = new Set();
  let max = 0;
  const pending = [];
  const fmt = (n) => `${prefix}-${String(n).padStart(pad, '0')}`;
  return {
    take(oldId) {
      const n = parseInt(String(oldId || '').split('-').pop(), 10);
      if (Number.isFinite(n) && n > 0 && !used.has(n)) {
        used.add(n);
        max = Math.max(max, n);
        return fmt(n);
      }
      const box = { code: null };
      pending.push(box);
      return box;
    },
    /** Rows without a usable old number get the next free numbers at the end. */
    finish() {
      for (const box of pending.splice(0)) {
        while (used.has(++max));
        used.add(max);
        box.code = fmt(max);
      }
      return max;
    },
    max: () => max,
    prefix,
  };
}
const code = (c) => (typeof c === 'string' ? c : c.code);

async function legacy(query) {
  const rows = await db.sql(`SELECT row_to_json(x)::text FROM (${query}) x`, LEGACY);
  return rows.map(([j]) => JSON.parse(j));
}

function compose(args, input) {
  const r = spawnSync('docker', ['compose', ...args], { cwd: ROOT, input, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`docker compose ${args.join(' ')}: ${(r.stderr || r.stdout).trim().slice(0, 800)}`);
  return r.stdout;
}
const psqlAdmin = (dbName, text) => compose(['exec', '-T', 'postgres', 'sh', '-c', `psql -U "$POSTGRES_USER" -d ${dbName} -v ON_ERROR_STOP=1 -qAt`], text);

function restoreLegacy(dump) {
  log(`restoring ${path.basename(dump)} into a temporary database`);
  psqlAdmin('postgres', `DROP DATABASE IF EXISTS ${LEGACY} WITH (FORCE);`);
  psqlAdmin('postgres', `CREATE DATABASE ${LEGACY};`);
  compose(['cp', dump, 'postgres:/tmp/legacy_import.dump']);
  try {
    compose(['exec', '-T', 'postgres', 'sh', '-c', `pg_restore -U "$POSTGRES_USER" -d ${LEGACY} --no-owner --no-privileges --exit-on-error /tmp/legacy_import.dump`]);
  } finally {
    compose(['exec', '-T', 'postgres', 'rm', '-f', '/tmp/legacy_import.dump']);
  }
}

// ─── users, business, branch (through the API, as the app would) ────────────────
async function assign(userId, roleId, extra) {
  const r = await api('POST', '/user-roles', { userId, roleId, ...extra }, { allowFail: true });
  if (r.__error && r.status !== 409) throw new Error(`assign role failed: ${r.status} ${r.message}`);
}

async function setup(branch, firstDay) {
  const { superAdmin, owner } = CONFIG;
  const made = {};
  await login(CONFIG.system);
  const roleByType = Object.fromEntries(rowsOf(await api('GET', '/roles')).map((r) => [r.role_type, r]));
  const users = rowsOf(await api('GET', '/users?limit=100'));
  let admin = users.find((x) => x.email === superAdmin.email);
  if (!admin) {
    made.superAdmin = superAdmin.password || password();
    admin = dataOf(await api('POST', '/users', { ...superAdmin, password: made.superAdmin }));
  } else if (!superAdmin.password) throw new Error(`${superAdmin.email} already exists: set SUPER_ADMIN_PASSWORD to its password`);
  await assign(idOf(admin), idOf(roleByType.super_admin));

  await login({ email: superAdmin.email, password: made.superAdmin || superAdmin.password });
  let biz = rowsOf(await api('GET', '/businesses')).find((b) => b.name === CONFIG.business.name);
  if (!biz) biz = dataOf(await api('POST', '/businesses', CONFIG.business));
  const businessId = idOf(biz);
  const have = rowsOf(await api('GET', `/branches?business_uuid=${businessId}`));
  const br = have.find((x) => x.name === branch.name) || dataOf(await api('POST', '/branches', {
    name: branch.name, branch_type: 'main_branch', business_uuid: businessId, country: 'Sri Lanka', city: CONFIG.business.city,
    address_line_1: clean(branch.address) || CONFIG.business.address_line_1, phone: clean(branch.phone) || CONFIG.business.phone,
    ...(clean(branch.email) ? { email: branch.email } : {}),
  }));
  const branchId = idOf(br);

  // business users are blocked without a subscription, so this comes before any owner call
  if (!rowsOf(await api('GET', `/subscriptions?business_id=${businessId}`)).length) {
    const plan = rowsOf(await api('GET', '/subscription-plans')).find((p) => p.name === CONFIG.plan);
    if (!plan) throw new Error(`no subscription plan named ${CONFIG.plan}`);
    await api('POST', '/subscriptions', { business_id: businessId, subscription_plan_uuid: idOf(plan), start_date: dateOf(new Date().toISOString()), end_date: CONFIG.subscriptionEnd, price_at_subscription: Number(plan.price ?? plan.monthly_price ?? 0) });
  }

  await login(CONFIG.system);
  let own = rowsOf(await api('GET', '/users?limit=100')).find((x) => x.email === owner.email);
  if (!own) {
    made.owner = owner.password || password();
    own = dataOf(await api('POST', '/users', { ...owner, password: made.owner, business_uuid: businessId }));
  } else if (!owner.password) throw new Error(`${owner.email} already exists: set OWNER_PASSWORD to its password`);
  await assign(idOf(own), idOf(roleByType.owner), { business_uuid: businessId });

  await login({ email: owner.email, password: made.owner || owner.password });
  ctx.businessId = businessId;
  const [[saved]] = await db.sql(`SELECT count(*) FROM business_setting WHERE business_id = '${businessId}'`, db.CORE_SYSTEM);
  if (+saved === 0) {
    // the SMS receipt as the old app sent it, signed with the shop's name
    const own = { sale_sms_text: `Thank you {name}! Your Purchase #{bill} for LKR {amount} has been recorded. ${CONFIG.business.name}` };
    for (const [uuid, key, def, isBusiness] of await db.sql('SELECT uuid, key, default_value, is_business_level FROM settings WHERE deleted_at IS NULL', db.CORE_SYSTEM)) {
      if (isBusiness !== 't') continue;
      await api('PATCH', '/settings/business', { setting_uuid: uuid, value: String(own[key] ?? def) }, { allowFail: true });
    }
  }
  // the shop existed before its first bill
  await db.sql(`
    UPDATE business SET created_at = LEAST(created_at, '${firstDay}') WHERE uuid = '${businessId}';
    UPDATE branches SET created_at = LEAST(created_at, '${firstDay}') WHERE uuid = '${branchId}';
    UPDATE users SET created_at = LEAST(created_at, '${firstDay}') WHERE uuid = '${idOf(own)}'`, db.CORE_SYSTEM);
  return { businessId, branchId, ownerId: idOf(own), made };
}

// ─── the old data, converted ───────────────────────────────────────────────────
const TABLES = {
  categories: 'uuid category_code business_id name created_by created_at updated_at deleted_at',
  sub_categories: 'uuid sub_category_code category_uuid business_id name created_by created_at updated_at deleted_at',
  brands: 'uuid brand_code business_id name created_by created_at updated_at deleted_at',
  products: 'uuid product_code business_id category_uuid sub_category_uuid brand_uuid name sku barcode slug unit description is_expiry_enabled is_warranty_enabled is_installment_enabled expiry_alert_days low_stock_threshold created_by created_at updated_at deleted_at',
  suppliers: 'uuid supplier_code business_id branch_id name phone email status created_by created_at updated_at deleted_at',
  supplier_contacts: 'uuid contact_code supplier_uuid business_id branch_id name phone email designation created_by created_at updated_at',
  customers: 'uuid customer_code business_id branch_id name phone email address badge created_at created_by updated_at deleted_at',
  loyalty_points: 'uuid customer_uuid business_id points_balance redeemed_points created_at updated_at',
  loyalty_points_history: 'uuid history_code loyalty_uuid customer_uuid transaction_type points reason processed_by processed_at',
  banks: 'uuid bank_code business_id branch_id account_number account_holder_name bank_name branch_name account_type current_balance is_cheque_enabled is_card_enabled is_active created_by created_at updated_at',
  current_stocks: 'uuid stock_code business_id branch_id product_uuid expiry_date purchase_price selling_price min_price last_price available_quantity created_at updated_at',
  purchases: 'uuid purchase_no business_id branch_id supplier_uuid total_amount total_discount gross_amount status purchased_at created_by created_at updated_at',
  purchase_items: 'uuid purchase_uuid stock_uuid quantity discount_per_item purchase_price price_code selling_price min_price last_price expiry_date',
  sales: 'uuid sales_no business_id branch_id customer_uuid total_amount total_discount gross_amount payment_method status sold_at checkout_status checkout_by checkout_at created_by created_at updated_at',
  sales_items: 'uuid sales_uuid stock_uuid product_uuid quantity discount_per_unit selling_price',
  credits: 'uuid credit_code business_id branch_id credit_type amount connected_party_type connected_party_uuid status start_date due_date created_by created_at updated_at',
  credit_payments: 'uuid payment_code credit_uuid amount received_by paid_at',
  cheques: 'uuid cheque_no business_id branch_id bank_uuid issued_date due_date amount status transaction_type reason created_by created_at updated_at',
  cash_transactions: 'uuid transaction_code business_id branch_id transaction_type amount connected_party_type connected_party_uuid reason created_by created_at updated_at',
  stock_movements: 'uuid movement_code business_id branch_id product_uuid movement_type movement_direction quantity reference_type reference_uuid remarks created_at created_by',
};

async function convert({ businessId: BIZ, branchId: BR, ownerId: BY }, rows) {
  // quantities are kept to the precision the app stores (0.01 today), so stock and movements agree
  const k = 10 ** rows.qtyScale;
  const Q = (n) => Math.round(Number(n) * k) / k;
  const out = Object.fromEntries(Object.keys(TABLES).map((t) => [t, []]));
  const emit = (t, ...v) => {
    if (v.length !== TABLES[t].split(' ').length) throw new Error(`${t}: ${v.length} values`);
    out[t].push(v);
  };
  const N = { CAT: numberer('CAT'), SUB: numberer('SUB'), BRD: numberer('BRD'), PRD: numberer('PRD'), SUP: numberer('SUP'), CST: numberer('CST'), PO: numberer('PO'), SAL: numberer('SAL'), CRD: numberer('CRD'), BNK: numberer('BNK'), CON: numberer('CON'), STK: numberer('STK') };
  const notes = [];
  const del = (r) => (r.is_active === false ? r.updated_at || r.created_at : null);

  for (const r of rows.categories) emit('categories', r.id, N.CAT.take(r.custom_id), BIZ, r.name.trim(), BY, r.created_at, r.updated_at, del(r));
  for (const r of rows.subcategories) emit('sub_categories', r.id, N.SUB.take(r.custom_id), r.category_id, BIZ, r.name.trim(), BY, r.created_at, r.updated_at, del(r));
  for (const r of rows.brands) emit('brands', r.id, N.BRD.take(r.custom_id), BIZ, r.name.trim(), BY, r.created_at, r.updated_at, del(r));

  // products: dates come from their first stock or sale, the old table has none
  const firstAt = rows.firstAt;
  const UNIT = { kg: 'kg', ltr: 'ltr', litres: 'ltr', m: 'm', pcs: 'pcs', cpcs: 'pcs', pcs8: 'pcs' };
  const stocksOf = {};
  for (const s of rows.stocks) (stocksOf[s.product_id] = stocksOf[s.product_id] || []).push(s);
  const productCode = {};
  for (const p of rows.products) {
    const st = stocksOf[p.id] || [];
    const unit = UNIT[String(p.unit || 'pcs').trim().toLowerCase()] || String(p.unit).trim().toLowerCase();
    const alert = Math.max(0, ...st.map((s) => s.expiry_alert_before || 0));
    productCode[p.id] = N.PRD.take(p.custom_id);
    emit('products', p.id, productCode[p.id], BIZ, p.category_id, p.sub_category_id, p.brand_id, p.name.trim(), clean(p.sku), clean(p.barcode), slug(p.name),
      unit, clean(p.description), st.some((s) => s.expiry_date), st.some((s) => clean(s.warranty_period)), st.some((s) => s.installment_availability),
      alert, Math.round(num(p.low_stock_threshold) || 0), BY, firstAt, firstAt, p.is_active === false ? firstAt : null);
  }

  for (const s of rows.suppliers) {
    emit('suppliers', s.id, N.SUP.take(s.custom_id), BIZ, BR, s.supplier_name.trim(), clean(s.contact_phone), clean(s.contact_email), s.is_active === false ? 'inactive' : 'active', BY, s.created_at, s.updated_at, null);
    if (clean(s.contact_person_name)) {
      emit('supplier_contacts', crypto.randomUUID(), N.CON.take(null), s.id, BIZ, BR, clean(s.contact_person_name), clean(s.contact_phone), clean(s.contact_email), null, BY, s.created_at, s.updated_at);
    }
  }

  const BADGES = new Set(['silver', 'bronze', 'gold', 'platinum', 'diamond']);
  const loyaltyId = {};
  const redeemed = {};
  for (const t of rows.loyalty) redeemed[t.customer_id] = (redeemed[t.customer_id] || 0) + (t.points_redeemed || 0);
  for (const c of rows.customers) {
    const badge = clean(c.badge) && BADGES.has(c.badge.toLowerCase()) ? c.badge.toLowerCase() : null;
    emit('customers', c.id, N.CST.take(c.custom_id), BIZ, BR, c.name.trim(), clean(c.phone), clean(c.email), clean(c.address), badge, c.created_at, BY, c.updated_at, del(c));
    loyaltyId[c.id] = crypto.randomUUID();
    emit('loyalty_points', loyaltyId[c.id], c.id, BIZ, c.loyalty_points || 0, redeemed[c.id] || 0, c.created_at, c.updated_at);
  }

  const bankByAccount = {};
  for (const b of rows.banks) {
    bankByAccount[String(b.account_no).trim()] = b.id;
    emit('banks', b.id, N.BNK.take(b.custom_id), BIZ, BR, String(b.account_no).trim(), CONFIG.business.legal_name, b.bank_name.trim(), clean(b.branch_name),
      ['savings', 'current', 'corporate'].includes(b.account_type) ? b.account_type : 'other', num(b.current_balance) || 0, true, false, true, BY, b.created_at, b.updated_at);
  }

  // stock batches keep their old ids, so bill lines find them
  const stockById = {};
  for (const s of rows.stocks) {
    stockById[s.id] = s;
    const price = num(s.selling_price) ?? num(s.purchase_price) ?? 0;
    emit('current_stocks', s.id, N.STK.take(s.custom_id), BIZ, BR, s.product_id, s.expiry_date, num(s.purchase_price), price, num(s.minimum_price), num(s.last_price), Q(s.quantity || 0), firstAt, rows.lastAt);
  }

  // stock movements: purchases in, sales out, and the difference to today's stock as opening stock
  const moved = {};
  let mvN = 0;
  const move = (product, type, dir, qty, refType, refId, remarks, at) => {
    if (!(qty > 0)) return;
    qty = Q(qty);
    if (!(qty > 0)) return;
    moved[product] = Q((moved[product] || 0) + (dir === 'in' ? qty : -qty));
    emit('stock_movements', crypto.randomUUID(), `MVT-${String(++mvN).padStart(4, '0')}`, BIZ, BR, product, type, dir, qty, refType, refId, remarks, at, BY);
  };

  // purchases
  const itemsOf = {};
  for (const i of rows.purchaseItems) (itemsOf[i.purchase_order_id] = itemsOf[i.purchase_order_id] || []).push(i);
  const poNo = {};
  const poById = {};
  for (const p of rows.purchases) {
    poNo[p.id] = N.PO.take(p.custom_id);
    poById[p.id] = p;
  }
  N.PO.finish();
  for (const p of rows.purchases) {
    const items = itemsOf[p.id] || [];
    const sum = r2(items.reduce((a, i) => a + num(i.quantity) * num(i.unit_cost), 0));
    const total = num(p.total_amount);
    const gross = Math.max(sum, total);
    const no = code(poNo[p.id]);
    emit('purchases', p.id, no, BIZ, BR, p.supplier_id, total, r2(gross - total), gross, 'received', p.created_at, BY, p.created_at, p.updated_at);
    for (const i of items) {
      const qty = Q(i.quantity);
      const cost = num(i.unit_cost);
      // the app links a purchase line to the product (its stock_uuid column points at products);
      // prices come from the batch bought at this cost
      const batches = stocksOf[i.product_id] || [];
      const s = batches.find((b) => num(b.purchase_price) === cost) || batches[batches.length - 1] || {};
      emit('purchase_items', i.id, p.id, i.product_id, qty, num(i.discount) || 0, cost, null, num(s.selling_price), num(s.minimum_price), num(s.last_price), s.expiry_date || null);
      move(i.product_id, 'purchase', 'in', qty, 'purchase', p.id, `Purchase ${no}`, p.created_at);
    }
  }

  // sales
  const linesOf = {};
  for (const l of rows.saleItems) (linesOf[l.sale_id] = linesOf[l.sale_id] || []).push(l);
  const saleNo = {};
  for (const s of rows.sales) saleNo[s.id] = N.SAL.take(s.custom_id);
  N.SAL.finish();
  const saleById = {};
  for (const s of rows.sales) {
    saleById[s.id] = s;
    const lines = linesOf[s.id] || [];
    const gross = r2(lines.reduce((a, l) => a + Q(l.quantity) * num(l.unit_price), 0));
    const total = num(s.final_amount);
    const no = code(saleNo[s.id]);
    const method = s.payment_mode === 'credit' ? 'credit' : s.payment_mode === 'cheque' ? 'cheque' : s.payment_mode === 'bank' || s.payment_mode === 'card' ? 'bank' : 'cash';
    emit('sales', s.id, no, BIZ, BR, s.customer_id, total, r2(gross - total), gross, method, 'completed', s.created_at, 'checked_out', BY, s.created_at, BY, s.created_at, s.created_at);
    for (const l of lines) {
      emit('sales_items', l.id, s.id, l.BranchProductStock_id, l.product_id, Q(l.quantity), num(l.discount) || 0, num(l.unit_price));
      move(l.product_id, 'sale', 'out', num(l.quantity), 'sale', s.id, `Sale ${no}`, s.created_at);
    }
  }

  // loyalty history
  let lpN = 0;
  for (const t of rows.loyalty) {
    if (!loyaltyId[t.customer_id]) continue;
    const reason = t.sale_id && saleNo[t.sale_id] ? `Sale ${code(saleNo[t.sale_id])}` : 'Points from the old system';
    if (t.points_added > 0) emit('loyalty_points_history', crypto.randomUUID(), `PNT-IMP-${++lpN}`, loyaltyId[t.customer_id], t.customer_id, 'earn', t.points_added, reason, BY, t.date);
    if (t.points_redeemed > 0) emit('loyalty_points_history', crypto.randomUUID(), `RDPT-IMP-${++lpN}`, loyaltyId[t.customer_id], t.customer_id, 'redeem', t.points_redeemed, reason === 'Points from the old system' ? reason : 'Points redeemed on sale', BY, t.date);
  }

  // credits and their payments
  const paysOf = {};
  for (const p of rows.creditPayments) (paysOf[p.credit_id] = paysOf[p.credit_id] || []).push(p);
  const creditNo = {};
  for (const c of rows.credits) creditNo[c.id] = N.CRD.take(c.custom_id);
  N.CRD.finish();
  let payN = 0;
  for (const c of rows.credits) {
    const pays = [...(paysOf[c.id] || [])];
    const amount = num(c.amount);
    const recorded = r2(pays.reduce((a, p) => a + num(p.amount), 0));
    const missing = r2(num(c.paid_amount || 0) - recorded);
    if (missing > 0) {
      // the old app counted this as paid but kept no payment row (and no cash entry)
      pays.push({ id: crypto.randomUUID(), amount: missing, payment_date: c.updated_at });
      notes.push(`credit ${code(creditNo[c.id])}: ${missing.toFixed(2)} paid in the old app without a payment record, added as one payment`);
    } else if (missing < 0) notes.push(`credit ${code(creditNo[c.id])}: payments add up to ${recorded}, more than the old paid amount ${c.paid_amount}; payments used`);
    const paid = r2(pays.reduce((a, p) => a + num(p.amount), 0));
    const status = paid === 0 ? 'active' : paid < amount ? 'partially_paid' : paid === amount ? 'settled' : 'overpaid';
    const payable = c.type === 'payable';
    const party = payable ? c.supplier_id || poById[c.purchase_order_id]?.supplier_id : c.customer_id;
    if (!party) throw new Error(`credit ${c.custom_id} has no customer or supplier`);
    emit('credits', c.id, code(creditNo[c.id]), BIZ, BR, payable ? 'payable' : 'receivable', amount, payable ? 'supplier' : 'customer', party, status, dateOf(c.created_at), c.due_date, BY, c.created_at, c.updated_at);
    for (const p of pays) emit('credit_payments', p.id, `CR-PAY-IMP-${++payN}`, c.id, num(p.amount), BY, p.payment_date || p.created_at);
  }

  // cheques the shop wrote to suppliers
  for (const q of rows.cheques) {
    const bank = bankByAccount[String(q.account_number || '').trim()] || rows.banks.find((b) => b.bank_name.trim() === String(q.bank_name).trim())?.id;
    if (!bank) throw new Error(`cheque ${q.cheque_no}: no bank account ${q.account_number}`);
    const po = q.purchase_order_id && poNo[q.purchase_order_id];
    const status = { pending: 'issued', cleared: 'cleared', bounced: 'bounced', cancelled: 'cancelled' }[q.status] || 'issued';
    emit('cheques', q.id, q.cheque_no.trim(), BIZ, BR, bank, dateOf(q.created_at), q.due_date, num(q.amount), status, q.sales_id ? 'in' : 'out',
      po ? `Purchase payment ${code(po)}` : q.sales_id && saleNo[q.sales_id] ? `Sale ${code(saleNo[q.sales_id])}` : clean(q.reason) || 'Cheque', BY, q.created_at, q.updated_at);
  }

  // cash ledger: every old row, linked to its bill, purchase or credit
  const cashSales = rows.sales.filter((s) => s.payment_mode === 'cash');
  const cashPos = rows.purchases.filter((p) => p.payment_method === 'cash');
  const near = (list, atKey, amtKey) => {
    const by = {};
    for (const x of list) (by[num(x[amtKey]).toFixed(2)] = by[num(x[amtKey]).toFixed(2)] || []).push(x);
    return (t, windowMs) => {
      const c = by[num(t.amount).toFixed(2)] || [];
      const at = Date.parse(t.date);
      let best = null;
      for (const x of c) {
        const d = Math.abs(Date.parse(x[atKey]) - at);
        if (!x.__used && d <= windowMs && (!best || d < best.d)) best = { x, d };
      }
      if (best) best.x.__used = true;
      return best && best.x;
    };
  };
  const findSale = near(cashSales, 'created_at', 'final_amount');
  const findPo = near(cashPos, 'created_at', 'total_amount');
  const ledger = rows.cash.map((t) => {
    const type = t.type === 'income' ? 'in' : 'out';
    let party = null;
    let partyId = null;
    let reason = clean(t.description) || clean(t.category) || 'Cash';
    if (t.category === 'sales') {
      const s = findSale(t, 10000);
      if (s) {
        reason = `Sale ${code(saleNo[s.id])}`;
        if (s.customer_id) [party, partyId] = ['customer', s.customer_id];
      } else notes.push(`cash ${t.transaction_id}: no matching cash bill, kept as "${reason}"`);
    } else if (t.category === 'purchase') {
      const p = findPo(t, 120000);
      if (p) {
        reason = `Purchase payment ${code(poNo[p.id])}`;
        [party, partyId] = ['supplier', p.supplier_id];
      } else notes.push(`cash ${t.transaction_id}: no matching cash purchase, kept as "${reason}"`);
    } else if (t.category === 'Receivable Paid') {
      const id = (String(t.description).match(/Credit ([0-9a-f-]{36})/) || [])[1];
      const c = id && rows.credits.find((x) => x.id === id);
      if (c) {
        reason = `Cash payment against Credit ${code(creditNo[c.id])}`;
        [party, partyId] = c.customer_id ? ['customer', c.customer_id] : [null, null];
      }
    }
    return { id: t.id, type, amount: num(t.amount), party, partyId, reason: reason.slice(0, 255), at: t.date, upd: t.updated_at };
  });
  ledger.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1));
  let run = 0;
  let low = 0;
  for (const t of ledger) {
    run = r2(run + (t.type === 'in' ? t.amount : -t.amount));
    low = Math.min(low, run);
  }
  // the old system let cash go below zero; the app refuses cash payments then
  let opening = 0;
  if (low < 0) {
    opening = r2(-low);
    ledger.unshift({ id: crypto.randomUUID(), type: 'in', amount: opening, party: 'other', partyId: null, reason: 'Opening cash balance brought forward (old system had no opening balance)', at: iso(Date.parse(firstAt) - 1000), upd: iso(Date.parse(firstAt) - 1000) });
  }
  let cN = 0;
  for (const t of ledger) emit('cash_transactions', t.id, `CSH-IMP-${String(++cN).padStart(6, '0')}`, BIZ, BR, t.type, t.amount, t.party, t.partyId, t.reason, BY, t.at, t.upd);

  // opening stock: what was on the shelf beyond what purchases and sales explain
  const onHand = {};
  for (const s of rows.stocks) onHand[s.product_id] = Q((onHand[s.product_id] || 0) + Q(s.quantity || 0));
  const openAt = iso(Date.parse(firstAt) - 1000);
  let openIn = 0;
  let openOut = 0;
  for (const p of rows.products) {
    const diff = Q((onHand[p.id] || 0) - (moved[p.id] || 0));
    if (diff > 0) {
      openIn++;
      move(p.id, 'adjustment', 'in', diff, 'opening_stock', null, 'Opening stock from the old system', openAt);
    } else if (diff < 0) {
      openOut++;
      move(p.id, 'adjustment', 'out', -diff, 'opening_stock', null, 'Stock difference from the old system (sold more than was bought)', rows.lastAt);
    }
  }

  for (const n of Object.values(N)) n.finish();
  // resolve codes that were numbered at the end
  for (const list of Object.values(out)) for (const row of list) for (let i = 0; i < row.length; i++) if (row[i] && typeof row[i] === 'object') row[i] = row[i].code;
  const counters = Object.values(N).filter((n) => n.max() > 0 && n.prefix !== 'STK').map((n) => [n.prefix, n.max()]);
  counters.push(['MVT', mvN]);
  return { out, counters, notes, opening, openIn, openOut };
}

/** A value longer than its column: a barcode scanned several times becomes one, the rest is cut. */
async function fit(out, notes) {
  const limits = {};
  for (const [t, c, n] of await db.sql(`SELECT table_name, column_name, character_maximum_length FROM information_schema.columns
      WHERE table_schema = 'public' AND character_maximum_length IS NOT NULL`)) (limits[t] = limits[t] || {})[c] = +n;
  for (const [table, cols] of Object.entries(TABLES)) {
    const names = cols.split(' ');
    for (const row of out[table]) {
      names.forEach((c, i) => {
        const max = limits[table]?.[c];
        const v = row[i];
        if (!max || typeof v !== 'string' || v.length <= max) return;
        const unit = (v.match(/^(.+?)\1+$/) || [])[1];
        row[i] = unit && unit.length <= max ? unit : v.slice(0, max);
        notes.push(`${table}.${c} "${v}" was longer than ${max} characters, saved as "${row[i]}"`);
      });
    }
  }
}

/** Streams the converted rows through one psql session, in one transaction. */
async function load(out, counters, businessId) {
  const child = spawn('docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c', 'exec psql -U "$POSTGRES_USER" -d peek_erp_core_business -q -v ON_ERROR_STOP=1'], { cwd: ROOT, stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  child.stderr.on('data', (d) => (err += d));
  child.stdin.on('error', () => {});
  const done = new Promise((resolve) => child.on('close', resolve));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-')), 'load.sql');
  const w = fs.createWriteStream(file);
  w.write('BEGIN;\n');
  for (const [table, cols] of Object.entries(TABLES)) {
    w.write(`COPY ${table} (${cols.split(' ').join(', ')}) FROM STDIN;\n`);
    for (const row of out[table]) w.write(`${row.map(cell).join('\t')}\n`);
    w.write('\\.\n');
  }
  for (const [prefix, n] of counters) {
    w.write(`INSERT INTO number_counters (business_id, prefix, last_number) VALUES ('${businessId}', '${prefix}', ${n}) ON CONFLICT (business_id, prefix) DO UPDATE SET last_number = GREATEST(number_counters.last_number, EXCLUDED.last_number);\n`);
  }
  w.write('COMMIT;\n');
  await new Promise((resolve) => w.end(resolve));
  fs.createReadStream(file).pipe(child.stdin);
  const status = await done;
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
  if (status !== 0) throw new Error(`load failed, nothing was saved: ${err.slice(0, 1500)}`);
}

async function analytics(branchId, from, to) {
  const jobs = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) jobs.push({ analytics_date: iso(t).slice(0, 10), branch_id: branchId });
  let failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let j = jobs.pop(); j; j = jobs.pop()) {
      const r = await api('POST', '/analytics/recalculate', j, { allowFail: true });
      if (r.__error && failed++ < 3) log(`analytics ${j.analytics_date}: ${r.status} ${r.message}`);
    }
  }));
  if (failed) throw new Error(`${failed} analytics days could not be calculated`);
  await db.sql(`
    UPDATE daily_analytics a SET total_expense_amount = x.amount
      FROM (SELECT branch_id, (purchased_at AT TIME ZONE 'UTC')::date AS day, SUM(total_amount) AS amount
              FROM purchases WHERE status = 'received' GROUP BY 1, 2) x
     WHERE x.branch_id = a.branch_id AND x.day = a.analytics_date`);
}

const CHECKS = {
  'bill totals match their lines (to 0.01 per bill)': `SELECT count(*) FROM sales s JOIN (SELECT sales_uuid, SUM(quantity * selling_price) g, SUM(quantity * (selling_price - discount_per_unit)) n FROM sales_items GROUP BY 1) l ON l.sales_uuid = s.uuid
     WHERE abs(s.gross_amount - l.g) > 0.01 OR abs(s.total_amount - l.n) > 0.01`,
  'every bill has lines': 'SELECT count(*) FROM sales s WHERE NOT EXISTS (SELECT 1 FROM sales_items i WHERE i.sales_uuid = s.uuid)',
  'stock on hand matches stock movements': `SELECT count(*) FROM (SELECT product_uuid, SUM(available_quantity) q FROM current_stocks GROUP BY 1) c
     FULL JOIN (SELECT product_uuid, SUM(CASE WHEN movement_direction = 'in' THEN quantity ELSE -quantity END) q FROM stock_movements GROUP BY 1) m USING (product_uuid)
     WHERE abs(COALESCE(c.q, 0) - COALESCE(m.q, 0)) > 0.001`,
  'no negative stock': 'SELECT count(*) FROM current_stocks WHERE available_quantity < 0',
  'cash never goes below zero': `SELECT count(*) FROM (SELECT SUM(CASE WHEN transaction_type = 'in' THEN amount ELSE -amount END) OVER (ORDER BY created_at, uuid) r FROM cash_transactions) x WHERE r < -0.001`,
  'credit payments match credit status': `SELECT count(*) FROM credits c LEFT JOIN (SELECT credit_uuid, SUM(amount) p FROM credit_payments GROUP BY 1) p ON p.credit_uuid = c.uuid
     WHERE c.status <> CASE WHEN COALESCE(p.p, 0) = 0 THEN 'active' WHEN p.p < c.amount THEN 'partially_paid' WHEN p.p = c.amount THEN 'settled' ELSE 'overpaid' END`,
  'loyalty balances match their history': `SELECT count(*) FROM loyalty_points l LEFT JOIN (SELECT loyalty_uuid, SUM(CASE WHEN transaction_type = 'earn' THEN points ELSE -points END) p FROM loyalty_points_history GROUP BY 1) h ON h.loyalty_uuid = l.uuid WHERE l.points_balance <> COALESCE(h.p, 0) OR l.points_balance < 0`,
  'daily analytics match the bills': `SELECT count(*) FROM daily_analytics a JOIN (SELECT branch_id, (sold_at AT TIME ZONE 'UTC')::date d, SUM(total_amount) t FROM sales WHERE status = 'completed' GROUP BY 1, 2) s ON s.branch_id = a.branch_id AND s.d = a.analytics_date WHERE abs(a.total_sales_amount - s.t) > 0.01`,
};

async function main() {
  const dump = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!dump || !fs.existsSync(dump)) throw new Error('usage: node docker/seed/legacy-import/index.js path/to/old.dump');
  const [[existing]] = await db.sql('SELECT (SELECT count(*) FROM sales) + (SELECT count(*) FROM products) + (SELECT count(*) FROM customers)');
  if (+existing > 0) throw new Error('the business database already has data. This import needs a fresh app (see README.md).');

  restoreLegacy(path.resolve(dump));
  const [branch, ...others] = await legacy('SELECT * FROM accounts_branch ORDER BY custom_id');
  if (others.length) throw new Error('the old data has more than one branch; this import handles one');
  const rows = {
    categories: await legacy('SELECT * FROM inventory_category ORDER BY created_at, custom_id'),
    subcategories: await legacy('SELECT * FROM inventory_subcategory ORDER BY created_at, custom_id'),
    brands: await legacy('SELECT * FROM inventory_brand ORDER BY created_at, custom_id'),
    products: await legacy('SELECT * FROM inventory_product ORDER BY custom_id'),
    stocks: await legacy('SELECT * FROM inventory_branchproductstock ORDER BY custom_id'),
    suppliers: await legacy('SELECT * FROM suppliers_supplier ORDER BY created_at'),
    customers: await legacy('SELECT * FROM customers_customer ORDER BY created_at'),
    loyalty: await legacy('SELECT * FROM customers_loyaltytransaction ORDER BY date'),
    banks: await legacy('SELECT * FROM banking_bankaccount ORDER BY created_at'),
    purchases: await legacy('SELECT * FROM purchases_purchaseorder ORDER BY created_at'),
    purchaseItems: await legacy('SELECT * FROM purchases_purchaseitem ORDER BY custom_id'),
    sales: await legacy('SELECT * FROM sales_sale ORDER BY created_at'),
    saleItems: await legacy('SELECT * FROM sales_saleitem ORDER BY custom_id'),
    credits: await legacy('SELECT * FROM finance_credit ORDER BY created_at'),
    creditPayments: await legacy('SELECT * FROM finance_creditpayment ORDER BY payment_date'),
    cheques: await legacy('SELECT * FROM finance_cheque ORDER BY created_at'),
    cash: await legacy('SELECT * FROM finance_cashtransaction ORDER BY date'),
  };
  const [[firstAt, lastAt]] = await db.sql(`SELECT to_json(min(t))#>>'{}', to_json(max(t))#>>'{}' FROM (
      SELECT created_at t FROM sales_sale UNION ALL SELECT created_at FROM purchases_purchaseorder UNION ALL SELECT date FROM finance_cashtransaction
      UNION ALL SELECT created_at FROM customers_customer UNION ALL SELECT created_at FROM inventory_category) x`, LEGACY);
  const [[qtyScale]] = await db.sql("SELECT numeric_scale FROM information_schema.columns WHERE table_name = 'sales_items' AND column_name = 'quantity'");
  Object.assign(rows, { firstAt: iso(Date.parse(firstAt) - 86400000), lastAt, qtyScale: +qtyScale });
  const lost = await legacy(`SELECT count(*) AS n FROM sales_saleitem WHERE quantity * ${10 ** +qtyScale} <> trunc(quantity * ${10 ** +qtyScale})`);
  // the app has no supplier address: keep them next to the dump
  const addresses = rows.suppliers.filter((s) => clean(s.address));
  const addressFile = path.resolve(dump).replace(/\.dump$/, '') + '.supplier-addresses.csv';
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  fs.writeFileSync(addressFile, ['supplier,phone,address', ...addresses.map((s) => [s.supplier_name.trim(), clean(s.contact_phone), clean(s.address)].map(q).join(','))].join('\n') + '\n');
  const [[empty]] = await db.sql(`SELECT (SELECT count(*) FROM banking_loan) + (SELECT count(*) FROM finance_installmentpayment) + (SELECT count(*) FROM inventory_stocktransfer)
      + (SELECT count(*) FROM payroll_payroll) + (SELECT count(*) FROM finance_cashdonation) + (SELECT count(*) FROM inventory_productinstallmentplan)`, LEGACY);
  if (+empty) throw new Error('the old data has loans, installments, transfers, payroll or donations, which this import does not handle yet');

  log(`old shop "${branch.name}": ${rows.products.length} products, ${rows.sales.length} bills, ${rows.purchases.length} purchases, ${rows.customers.length} customers`);
  const ids = await setup(branch, rows.firstAt);
  log(`business ready: ${CONFIG.business.name}`);
  if (ids.made.superAdmin || ids.made.owner) {
    log('new logins, keep these passwords:');
    if (ids.made.superAdmin) log(`  super admin ${CONFIG.superAdmin.email}  ${ids.made.superAdmin}`);
    if (ids.made.owner) log(`  owner       ${CONFIG.owner.email}  ${ids.made.owner}`);
  }
  const r = await convert(ids, rows);
  await fit(r.out, r.notes);
  log(`converted; loading ${Object.values(r.out).reduce((a, x) => a + x.length, 0)} rows`);
  await load(r.out, r.counters, ids.businessId);
  await db.sql('ANALYZE');

  log('calculating daily figures');
  Object.assign(ctx, { businessId: ids.businessId, branchId: null });
  await analytics(ids.branchId, dateOf(rows.firstAt), dateOf(new Date().toISOString()));

  let bad = 0;
  for (const [name, q] of Object.entries(CHECKS)) {
    const [[n]] = await db.sql(q);
    if (+n) bad++;
    console.log(`${+n ? 'FAIL' : ' ok '}  ${name}${+n ? ` (${n} rows)` : ''}`);
  }
  psqlAdmin('postgres', `DROP DATABASE IF EXISTS ${LEGACY} WITH (FORCE);`);
  await db.end();

  console.log('\nImported:');
  for (const [t, list] of Object.entries(r.out)) console.log(`  ${t.padEnd(24)} ${list.length}`);
  if (r.opening) console.log(`\nOpening cash balance added: ${r.opening.toFixed(2)} LKR (the old cash ledger went this far below zero)`);
  console.log(`Opening stock: ${r.openIn} products in, ${r.openOut} products with more sold than bought`);
  if (+lost[0].n) console.log(`Quantities: ${lost[0].n} bill lines were weighed finer than the app stores (0.${'0'.repeat(rows.qtyScale - 1)}1) and were rounded; their bills keep the amount the customer paid`);
  console.log(`Supplier addresses (the app has no field for them): ${addresses.length} in ${addressFile}`);
  if (r.notes.length) console.log(`\nNotes:\n  ${r.notes.join('\n  ')}`);
  console.log('\nLogins:');
  console.log(`  super admin  ${CONFIG.superAdmin.email}  ${ids.made.superAdmin ? `password: ${ids.made.superAdmin}` : '(existing password)'}`);
  console.log(`  owner        ${CONFIG.owner.email}  ${ids.made.owner ? `password: ${ids.made.owner}` : '(existing password)'}`);
  if (bad) process.exitCode = 1;
}

main().catch((e) => {
  console.error('IMPORT FAILED:', e.message);
  process.exit(1);
});
