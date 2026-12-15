'use strict';
/**
 * Simulates one year of a busy supermarket and writes one COPY file per table.
 *
 * The rows follow what the app writes for the same action (sales.orchestrator, purchase.service,
 * stockAdjustment.service, credit/cheque/installment services). Stock, cash and bank balances are
 * tracked as it goes, so nothing is sold that is not on the shelf and no account goes below zero.
 */
const fs = require('fs');
const path = require('path');
const SRC = '../../../peek_erp_system_backend/apps/core-business/src/utils';
const { calculateMonthlyPayment, calculateTotalPayable, buildSchedule } = require(`${SRC}/installmentCalculator`);
const { encodePriceCode } = require(`${SRC}/priceCode`);
const { SUPPLIERS, BOUGHT_TOGETHER, buildProducts } = require('./catalogue');
const { E, between, calendar, shock, season, closingHour } = require('./scenarios');

const DAY = 86400000;
const HOUR = 3600000;
const TZ = 5.5 * HOUR; // Sri Lanka
const r2 = (n) => Math.round(n * 100) / 100;
const dateOf = (ms) => new Date(ms + TZ).toISOString().slice(0, 10);
const iso = (ms) => new Date(ms).toISOString();
const roundPrice = (v) => (v < 100 ? Math.max(5, Math.round(v / 5) * 5) : Math.round(v / 10) * 10);

// bills on an average weekday, and monthly running costs [day, reason, amounts per branch, ledger]
const BASE_BILLS = [320, 190, 130];
const EXPENSES = [
  [1, 'Shop rent', [1150000, 620000, 480000], 'bank'],
  [5, 'Security service', [210000, 140000, 120000], 'bank'],
  [8, 'Internet & software', [38000, 24000, 24000], 'bank'],
  [12, 'Water bill', [46000, 29000, 22000], 'cash'],
  [15, 'Electricity bill', [890000, 540000, 410000], 'bank'],
  [18, 'Transport & delivery', [180000, 110000, 90000], 'cash'],
  [20, 'Marketing & leaflets', [120000, 60000, 45000], 'bank'],
  [25, 'Staff salaries', [2350000, 1380000, 1060000], 'bank'],
  [28, 'Staff EPF & ETF', [352000, 207000, 159000], 'bank'],
];
const OPENING_BANK = [32000000, 20000000, 15000000];
const OPENING_CASH = [4000000, 2500000, 1800000];
const FIRST = 'Nimal Kasun Saman Chamari Dilini Ishara Tharindu Malini Sanduni Pradeep Nadeesha Kavinda Hiruni Mahesh Anjali Suresh Priya Arun Kavitha Rajesh Thushara Lahiru Nirmala Fathima Mohamed Ayesha Rizwan Shalini Gayan Dinesh Yasodha Sajith Harini Vithya Senthil Ruwani Upul Deepika Azmi Sharmila Buddhika Oshadi Roshini Vimal'.split(' ');
const LAST = 'Perera Fernando Silva Jayasinghe Bandara Wickramasinghe Rathnayake Dissanayake Kumara Herath Gunawardena Senanayake Sivakumar Thambirajah Nadarajah Hassan Ekanayake Weerasinghe Abeysekara Samarasinghe Peiris Dias Cooray Rodrigo Ranasinghe Jayawardena Kariyawasam Hettiarachchi Edirisinghe Munasinghe Ismail Farook Rajaratnam Selvanayagam Withanage'.split(' ');
const STREETS = ['Temple Road', 'Main Street', 'Station Road', 'Lake Drive', 'Hill Street', 'Church Road', 'School Lane', 'Beach Road'];
const AREAS = [['Borella', 'Dematagoda', 'Rajagiriya', 'Nugegoda'], ['Negombo', 'Kochchikade', 'Katunayake'], ['Galle', 'Unawatuna', 'Karapitiya']];
const TRADE = ['Cafe', 'Restaurant', 'Guest House', 'Hotel', 'Caterers', 'Canteen', 'Grocery'];
const TRADE_NAMES = ['Blue Lotus', 'Palm Grove', 'Sea Breeze', 'Golden Spoon', 'Spice Corner', 'Lakeview', 'Sunset', 'Banyan', 'Rosewood', 'Coral', 'Green Leaf', 'Royal Palm', 'Ocean Pearl', 'Hilltop', 'Cinnamon Tree', 'Moonlight', 'River Side', 'Araliya', 'Old Fort', 'Silver Star', 'Harbour', 'Mango Tree', 'Lagoon', 'Paddy Field', 'White House', 'Clock Tower', 'Coconut', 'Orchid', 'Kingfisher', 'Lighthouse', 'Seaside', 'Village', 'Garden', 'Peacock', 'Olive', 'Jasmine'];

const TABLES = {
  categories: 'uuid category_code business_id name description created_by created_at updated_at',
  sub_categories: 'uuid sub_category_code category_uuid business_id name created_by created_at updated_at',
  brands: 'uuid brand_code business_id name description created_by created_at updated_at',
  products: 'uuid product_code business_id category_uuid sub_category_uuid brand_uuid name sku barcode slug unit description is_expiry_enabled is_warranty_enabled is_installment_enabled expiry_alert_days low_stock_threshold created_by created_at updated_at',
  suppliers: 'uuid supplier_code business_id name phone email status created_by created_at updated_at',
  supplier_contacts: 'uuid contact_code supplier_uuid business_id name phone email designation created_by created_at updated_at',
  supplier_contracts: 'uuid contract_code supplier_uuid contact_person_uuid business_id start_date end_date version status created_by created_at updated_at',
  customers: 'uuid customer_code business_id branch_id name phone email address badge created_at created_by updated_at',
  loyalty_points: 'uuid customer_uuid business_id points_balance redeemed_points created_at updated_at',
  banks: 'uuid bank_code business_id branch_id account_number account_holder_name bank_name branch_name branch_code account_type current_balance is_cheque_enabled is_card_enabled is_active created_by created_at updated_at',
  installment_plans: 'uuid plan_code business_id product_uuid base_selling_price down_payment period_months interest_rate monthly_payment total_payable is_active created_by created_at updated_at',
  current_stocks: 'uuid business_id branch_id product_uuid expiry_date purchase_price selling_price min_price last_price available_quantity created_at updated_at',
  purchases: 'uuid purchase_no business_id branch_id supplier_uuid total_amount total_discount gross_amount status purchased_at created_by created_at updated_at',
  purchase_items: 'uuid purchase_uuid stock_uuid quantity discount_per_item purchase_price price_code selling_price min_price last_price expiry_date',
  sales: 'uuid sales_no business_id branch_id customer_uuid total_amount total_discount gross_amount payment_method status sold_at checkout_status checkout_by checkout_at created_by created_at updated_at',
  sales_items: 'uuid sales_uuid stock_uuid product_uuid quantity discount_per_unit selling_price',
  non_stock_sale_items: 'uuid sales_uuid name unit quantity cost_per_unit discount_per_unit selling_price created_by created_at updated_at',
  installment_contracts: 'uuid contract_code business_id branch_id sale_uuid customer_uuid plan_uuid product_uuid stock_uuid selling_price down_payment remaining_balance period_months interest_rate monthly_payment total_payable paid_installments status started_at created_by created_at updated_at',
  installment_payments: 'uuid business_id contract_uuid payment_number due_date amount status paid_at paid_amount payment_method transaction_ref created_at updated_at',
  cash_transactions: 'uuid transaction_code business_id branch_id transaction_type amount connected_party_type connected_party_uuid reason created_by created_at updated_at',
  bank_transactions: 'uuid transaction_code business_id branch_id bank_uuid transaction_type amount reference_type reference_uuid reason created_by created_at updated_at',
  cheques: 'uuid cheque_no business_id branch_id bank_uuid issued_date due_date amount status transaction_type reason created_by created_at updated_at',
  credits: 'uuid credit_code business_id branch_id credit_type amount connected_party_type connected_party_uuid status start_date due_date created_by created_at updated_at',
  credit_payments: 'uuid payment_code credit_uuid amount received_by paid_at',
  loyalty_points_history: 'uuid history_code loyalty_uuid customer_uuid transaction_type points reason processed_by processed_at',
  sales_returns: 'uuid sales_return_code sales_id business_id branch_id customer_id notes return_date total_return_amount refund_method refund_status approval_status created_by created_at updated_at',
  sales_return_items: 'uuid sales_return_id stock_uuid product_uuid product_id quantity unit_price return_reason condition_status created_by created_at updated_at',
  stock_adjustments: 'uuid adjustment_code business_id branch_id adjustment_type destination_branch_id reason total_loss_amount status created_by approved_at approved_by created_at updated_at',
  stock_adjustment_items: 'uuid stock_adjustment_uuid product_uuid stock_uuid quantity adjustment_type purchase_price',
  purchase_returns: 'uuid purchase_return_id purchase_id supplier_id return_date total_return_amount reason approval_status created_by created_at updated_at',
  purchase_return_items: 'uuid purchase_return_id product_id quantity unit_cost condition_status created_by created_at updated_at',
  stock_movements: 'uuid movement_code business_id branch_id product_uuid movement_type movement_direction quantity reference_type reference_uuid remarks created_at created_by',
};

function generate({ businessId: BIZ, branchIds, staff }, { outDir, now, days = 365, scale = 1, seed = 2026, log = console.log }) {
  // ─── random numbers and ids (same seed = same data) ────────────────────────
  let s = seed >>> 0;
  const rnd32 = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  const rand = () => rnd32() / 4294967296;
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const chance = (p) => rand() < p;
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
  const hex = (n) => n.toString(16).padStart(8, '0');
  const uuid = () => {
    const h = hex(rnd32()) + hex(rnd32()) + hex(rnd32()) + hex(rnd32());
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[parseInt(h[16], 16) & 3]}${h.slice(17, 20)}-${h.slice(20)}`;
  };

  // ─── output ────────────────────────────────────────────────────────────────
  const out = {};
  const counts = {};
  for (const t of Object.keys(TABLES)) {
    out[t] = { fd: fs.openSync(path.join(outDir, `${t}.copy`), 'w'), buf: [], cols: TABLES[t].split(' ').length };
    counts[t] = 0;
  }
  const cell = (v) => (v === null || v === undefined ? '\\N' : v === true ? 't' : v === false ? 'f' : v);
  const emit = (t, ...v) => {
    const o = out[t];
    if (v.length !== o.cols) throw new Error(`${t}: ${v.length} values for ${o.cols} columns`);
    o.buf.push(v.map(cell).join('\t'));
    counts[t]++;
    if (o.buf.length >= 5000) {
      fs.writeSync(o.fd, `${o.buf.join('\n')}\n`);
      o.buf = [];
    }
  };
  const seqs = {};
  const code = (prefix) => `${prefix}-${String((seqs[prefix] = (seqs[prefix] || 0) + 1)).padStart(4, '0')}`;
  let refN = 0;
  const ref = (prefix, t) => `${prefix}-${t.toString(36).toUpperCase()}-${(++refN).toString(16).toUpperCase().padStart(6, '0')}`;

  // ─── time ──────────────────────────────────────────────────────────────────
  const today = dateOf(now);
  const start = Date.parse(`${today}T00:00:00Z`) - TZ - days * DAY;
  const opening = start - DAY;
  const cutoff = now - 2 * 60000;

  const B = [0, 1, 2];
  const OWNER = staff.owner;
  const MANAGER = ['colombo', 'negombo', 'galle'].map((b) => staff[`${b}.manager`]);
  const CASHIERS = [6, 4, 3].map((n, b) => Array.from({ length: n }, (_, i) => staff[`${['colombo', 'negombo', 'galle'][b]}.cashier${i + 1}`]));
  const FRAUD = staff['negombo.cashier3'];

  // ─── master data ───────────────────────────────────────────────────────────
  const products = buildProducts();
  const byName = Object.fromEntries(products.map((p) => [p.name, p]));
  const masterAt = iso(opening - 20 * DAY);
  const catId = {};
  const subId = {};
  const brandId = {};
  for (const p of products) {
    if (!catId[p.category]) {
      catId[p.category] = uuid();
      emit('categories', catId[p.category], code('CAT'), BIZ, p.category, `${p.category} department`, OWNER, masterAt, masterAt);
    }
    if (!subId[p.sub]) {
      subId[p.sub] = uuid();
      emit('sub_categories', subId[p.sub], code('SUB'), catId[p.category], BIZ, p.sub, OWNER, masterAt, masterAt);
    }
    if (!brandId[p.brand]) {
      brandId[p.brand] = uuid();
      emit('brands', brandId[p.brand], code('BRD'), BIZ, p.brand, `${p.brand} products`, OWNER, masterAt, masterAt);
    }
    p.id = uuid();
    p.perishable = p.shelf > 0 && p.shelf <= 8;
    // one or two ordinary price rises in the year; cost moves two weeks before the shelf price
    p.rises = Array.from({ length: int(1, 2) }, () => [int(40, days - 20), 1 + int(2, 5) / 100]);
    const at = p.tag === 'launch' ? iso(Date.parse(`${E.launch}T00:00:00Z`) - 3 * DAY) : masterAt;
    emit('products', p.id, code('PRD'), BIZ, catId[p.category], subId[p.sub], brandId[p.brand], p.name, `HL-${10001 + p.i}`,
      `479${String(2000000000 + p.i * 7919).slice(-10)}`, p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), p.unit,
      `${p.brand} ${p.name}`, p.shelf > 0, p.category === 'Home Appliances', p.hp, p.shelf > 0 ? p.alert : 0,
      p.pop < 3 ? 2 : p.pop < 15 ? 8 : p.pop < 40 ? 15 : 30, OWNER, at, at);
  }
  const priceAt = (p, d, date) => {
    let f = 1;
    for (const [day, r] of p.rises) if (d >= day) f *= r;
    if (p.tag === 'rice' && date >= E.rice.priceFrom) f *= E.rice.price;
    if (p.tag === 'oil' && date >= E.oil.priceFrom) f *= E.oil.price;
    return roundPrice(p.price * f);
  };
  const costAt = (p, d, date) => {
    let f = 1;
    for (const [day, r] of p.rises) if (d >= day - 14) f *= r;
    if (p.tag === 'rice' && date >= E.rice.costFrom) f *= E.rice.cost;
    if (p.tag === 'oil' && date >= E.oil.costFrom) f *= E.oil.cost;
    return r2(p.price * (1 - p.margin) * f);
  };

  const suppliers = SUPPLIERS.map(([name, city, brands, every, terms], i) => {
    const sup = { id: uuid(), i, name, every, terms, products: products.filter((p) => brands.includes(p.brand)) };
    const domain = `${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`;
    emit('suppliers', sup.id, code('SUP'), BIZ, name, `+9411${2300000 + i * 4111}`, `sales@${domain}`, 'active', OWNER, masterAt, masterAt);
    const contacts = ['Sales Manager', 'Accounts Executive'].map((role, k) => {
      const id = uuid();
      const f = FIRST[(i * 5 + k * 11) % FIRST.length];
      emit('supplier_contacts', id, code('CON'), sup.id, BIZ, `${f} ${LAST[(i * 3 + k * 7) % LAST.length]}`, `+9471${4000000 + (i * 2 + k) * 5171}`, `${f.toLowerCase()}@${domain}`, role, OWNER, masterAt, masterAt);
      return id;
    });
    const contract = (from, to, version, status) => emit('supplier_contracts', uuid(), code('CTR'), sup.id, contacts[0], BIZ, dateOf(start + from * DAY), dateOf(start + to * DAY), version, status, OWNER, iso(start + Math.min(from, days) * DAY), iso(start + Math.min(Math.max(from, 0), days) * DAY));
    if (i % 3 === 0) contract(-30, days + 14 + i * 5, 1, 'active'); // some run out soon
    else {
      contract(-180, 184, 1, 'expired');
      contract(185, 549, 2, 'active');
    }
    return sup;
  });

  const banks = B.map((b) => ({ id: uuid(), b, balance: 0 }));
  const cash = [0, 0, 0];
  // money available for payments: this morning's balance less what was paid out today
  const free = B.map(() => ({ cash: 0, bank: 0 }));
  const cashTx = (b, type, amount, party, partyId, reason, by, t, prefix) => {
    cash[b] = r2(cash[b] + (type === 'in' ? amount : -amount));
    if (type === 'out') free[b].cash -= amount;
    const at = iso(t);
    const c = ref(prefix, t);
    emit('cash_transactions', uuid(), c, BIZ, branchIds[b], type, amount, party, partyId, reason, by, at, at);
    return c;
  };
  const bankTx = (b, type, amount, refType, refId, reason, by, t, prefix) => {
    banks[b].balance = r2(banks[b].balance + (type === 'credit' ? amount : -amount));
    if (type === 'debit') free[b].bank -= amount;
    const at = iso(t);
    const c = prefix === 'BNKTX' ? code('BNKTX') : ref(prefix, t);
    emit('bank_transactions', uuid(), c, BIZ, branchIds[b], banks[b].id, type, amount, refType, refId, reason, by, at, at);
    return c;
  };
  for (const b of B) {
    bankTx(b, 'credit', OPENING_BANK[b], 'opening', null, 'Opening balance', OWNER, opening + 6 * HOUR, 'BNKTX');
    cashTx(b, 'in', OPENING_CASH[b], 'other', null, 'Opening cash float', OWNER, opening + 6 * HOUR, 'CSH');
  }

  // ─── customers ─────────────────────────────────────────────────────────────
  const customers = [];
  let nameN = 0;
  const nextName = () => {
    const n = (nameN++ * 607) % (FIRST.length * LAST.length);
    return [FIRST[n % FIRST.length], LAST[Math.floor(n / FIRST.length)], nameN];
  };
  function addCustomer(b, at, trade) {
    const c = { id: uuid(), loyaltyId: uuid(), code: null, b, at, points: 0, redeemed: 0, trade: !!trade, last: at };
    const [f, l, n] = nextName();
    c.name = trade || `${f} ${l}`;
    c.email = chance(0.6) || trade ? `${c.name.toLowerCase().replace(/[^a-z]+/g, '.')}${n}@example.com` : null;
    c.phone = `+947${pick(['0', '1', '2', '6', '7', '8'])}${String(1000000 + ((n * 7331) % 8999999))}`;
    c.address = `${int(1, 280)} ${pick(STREETS)}, ${pick(AREAS[b])}`;
    // a few visit very often, most now and then
    c.weight = trade ? 0 : 0.25 + Math.exp(gauss() * 0.75);
    c.baby = chance(0.12);
    c.vegetarian = chance(0.09);
    c.card = rand();
    c.leaves = chance(0.14) ? at + int(60, 500) * DAY : Infinity;
    if (b === 2 && chance(0.16)) c.leaves = Math.min(c.leaves, Date.parse(E.competitor) + int(0, 40) * DAY);
    c.favourites = Array.from({ length: 12 }, () => sampleBase());
    c.code = code('CST');
    customers.push(c);
    return c;
  }
  const baseCum = [];
  products.reduce((a, p, i) => (baseCum[i] = a + (p.tag === 'baby' || p.tag === 'launch' ? 0 : p.pop)), 0);
  const search = (cum, x) => {
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] > x) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  function sampleBase() {
    return products[search(baseCum, rand() * baseCum[baseCum.length - 1])];
  }
  const known = Array.from({ length: 1400 }, () => opening - rand() * 700 * DAY).sort((a, b) => a - b);
  for (const at of known) addCustomer(search([0.5, 0.8, 1], rand()), at);
  // hotels, cafes and small shops that buy in bulk, mostly on credit
  const traders = TRADE_NAMES.map((n, i) => {
    const b = [0, 1, 2, 0][i % 4];
    const c = addCustomer(b, opening - int(100, 600) * DAY, `${n} ${TRADE[i % TRADE.length]}`);
    c.everyDays = int(3, 8);
    c.size = 2 + rand() * 4;
    c.stopsPaying = i === 5 || i === 17 || i === 26 ? int(150, 290) : Infinity; // day number
    c.habit = int(-5, 9); // days around the due date
    c.unpaid = 0;
    return c;
  });

  // ─── stock ─────────────────────────────────────────────────────────────────
  const allBatches = [];
  const shelfStock = B.map(() => products.map(() => [])); // sellable batches, earliest expiry first
  const onHand = (b, p) => shelfStock[b][p.i].reduce((a, x) => a + x.qty, 0);
  const move = (b, p, type, dir, qty, refType, refId, remarks, t, by, mv) =>
    emit('stock_movements', uuid(), mv || code('MVT'), BIZ, branchIds[b], p.id, type, dir, qty, refType, refId, remarks, iso(t), by);
  function receive(b, p, qty, cost, price, min, last, exp, t) {
    const list = shelfStock[b][p.i];
    let x = list.find((y) => y.cost === cost && y.exp === exp);
    if (!x) {
      x = { id: uuid(), b, p, cost, price, min, last, exp, qty: 0, at: t, upd: t };
      allBatches.push(x);
      list.push(x);
      list.sort((m, n) => (m.exp || '9') < (n.exp || '9') ? -1 : (m.exp || '9') > (n.exp || '9') ? 1 : m.at - n.at);
    }
    x.qty += qty;
    x.upd = Math.max(x.upd, t);
    return x;
  }
  function take(x, qty, t) {
    if (qty > x.qty) throw new Error(`oversold ${x.p.name}`);
    x.qty -= qty;
    x.upd = Math.max(x.upd, t);
    if (!x.qty) {
      const list = shelfStock[x.b][x.p.i];
      list.splice(list.indexOf(x), 1);
    }
  }
  function putBack(x, qty, t) {
    const list = shelfStock[x.b][x.p.i];
    if (!list.includes(x)) list.unshift(x);
    x.qty += qty;
    x.upd = Math.max(x.upd, t);
  }

  // ─── credits, cheques, installments ────────────────────────────────────────
  const credits = [];
  const cheques = [];
  const contracts = [];
  let chequeN = 0;
  const addCredit = (b, type, amount, party, partyId, t, dueDays, by, extra = {}) => {
    const c = { id: uuid(), code: code('CRD'), b, type, amount, paid: 0, party, partyId, status: 'active', start: dateOf(t), due: dateOf(t + dueDays * DAY), by, at: t, upd: t, ...extra };
    credits.push(c);
    return c;
  };
  const addCheque = (b, dir, amount, reason, t, dueDays, by, extra = {}) =>
    cheques.push({ id: uuid(), no: `${dir === 'in' ? 'CHQ' : ['NSB', 'CTB', 'SDB'][b]}-${300100 + chequeN++}`, b, dir, amount, reason, issued: dateOf(t), due: dateOf(t + dueDays * DAY), status: 'issued', by, at: t, upd: t, ...extra });
  let payN = 0;
  function payCredit(c, amount, t, viaBank) {
    const by = MANAGER[c.b];
    const id = uuid();
    emit('credit_payments', id, `CR-PAY-${t}-${++payN}`, c.id, amount, by, iso(t));
    c.paid = r2(c.paid + amount);
    c.upd = t;
    c.status = c.paid >= c.amount ? 'settled' : 'partially_paid';
    const outgoing = c.type === 'payable';
    if (viaBank) bankTx(c.b, outgoing ? 'debit' : 'credit', amount, 'credit_payment', id, `Payment against Credit ${c.code}`, by, t, 'BX-CR');
    else cashTx(c.b, outgoing ? 'out' : 'in', amount, c.party, c.partyId, `Cash payment against Credit ${c.code}`, by, t, 'CX-CR');
  }
  const canPay = (b, amount) => {
    const viaBank = free[b].bank - amount > 1500000;
    const viaCash = free[b].cash - amount > 400000;
    if (viaBank && viaCash) return free[b].cash > free[b].bank * 0.6 ? 'cash' : 'bank';
    return viaBank ? 'bank' : viaCash ? 'cash' : null;
  };

  // ─── purchasing ────────────────────────────────────────────────────────────
  const purchases = [];
  function order(b, sup, items, t, status, d, date) {
    const gross = r2(items.reduce((a, x) => a + x.qty * x.cost, 0));
    const discount = status === 'received' && gross > 400000 && chance(0.25) ? r2(gross * 0.01) : 0;
    const po = { id: uuid(), no: code('PO'), b, sup, gross, discount, total: r2(gross - discount), status, at: t, upd: t, items, by: b === 0 && staff.stock && chance(0.6) ? staff.stock : MANAGER[b] };
    for (const x of items) emit('purchase_items', uuid(), po.id, x.p.id, x.qty, 0, x.cost, encodePriceCode(x.cost), x.price, x.min, x.last, x.exp);
    purchases.push(po);
    if (status !== 'received') return po;
    const got = t + HOUR / 2;
    po.upd = got;
    for (const x of items) {
      move(b, x.p, 'purchase', 'in', x.qty, 'purchase', po.id, `Purchase ${po.no}`, got, po.by);
      x.batch = receive(b, x.p, x.qty, x.cost, x.price, x.min, x.last, x.exp, got);
    }
    let how = sup.terms;
    if (how === 'credit' && chance(0.2)) how = 'bank';
    if (how === 'cash' || how === 'bank') how = canPay(b, po.total) || 'credit';
    if (how === 'cash') cashTx(b, 'out', po.total, 'supplier', sup.id, `Purchase payment ${po.no}`, MANAGER[b], got, 'CX-PO');
    else if (how === 'bank') bankTx(b, 'debit', po.total, 'purchase', po.id, `Purchase payment ${po.no}`, MANAGER[b], got, 'BX-PO');
    else if (how === 'cheque') addCheque(b, 'out', po.total, `Purchase payment ${po.no}`, got, int(7, 21), MANAGER[b]);
    else addCredit(b, 'payable', po.total, 'supplier', sup.id, got, pick([14, 21, 30, 30]), MANAGER[b]);
    return po;
  }

  // ─── demand ────────────────────────────────────────────────────────────────
  const demand = B.map(() => new Float64Array(products.length)); // smoothed daily demand, season removed
  const wished = B.map(() => new Float64Array(products.length));
  const BRANCH_TASTE = [
    (p) => (p.category === 'Frozen & Ice Cream' || p.category === 'Baby Care' ? 1.2 : 1),
    (p) => (p.sub === 'Fish & Seafood' ? 1.7 : p.category === 'Beverages' ? 1.1 : 1),
    (p) => (p.tag === 'heat' ? 1.2 : p.category === 'Home Appliances' ? 0.7 : 1),
  ];
  const pairs = new Map();
  for (const [a, b, p] of BOUGHT_TOGETHER) {
    if (!pairs.has(a)) pairs.set(a, []);
    pairs.get(a).push([byName[b], p]);
  }
  let cum = null;
  function prepareDay(date, progress) {
    cum = B.map((b) => {
      let a = 0;
      return Float64Array.from(products, (p) => (a += p.pop * season(p, date, progress) * BRANCH_TASTE[b](p) * (p.tag === 'baby' ? 0.35 : 1)));
    });
  }
  const quantity = (p) => {
    let q = 1;
    const more = p.maxQty > 4 ? 0.5 : 0.24;
    while (q < p.maxQty && chance(more)) q++;
    return q;
  };
  function basket(b, customer) {
    const r = rand();
    const n = r < 0.45 ? int(1, 4) : r < 0.82 ? int(4, 10) : int(10, 22);
    const lines = new Map();
    const total = cum[b][products.length - 1];
    for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
      const p = customer && chance(0.3) ? pick(customer.favourites) : products[search(cum[b], rand() * total)];
      if (lines.has(p) || (customer && customer.vegetarian && p.tag === 'meat')) continue;
      lines.set(p, quantity(p));
      i++;
      for (const [q, prob] of pairs.get(p.name) || []) if (!lines.has(q) && chance(prob)) lines.set(q, 1);
    }
    if (customer && customer.baby && chance(0.35)) {
      const p = pick(products.filter((x) => x.tag === 'baby'));
      if (!lines.has(p)) lines.set(p, 1);
    }
    return lines;
  }
  const BULK = products.filter((p) => ['Rice', 'Flour & Pulses', 'Oils & Coconut', 'Spices', 'Sugar, Salt & Sauces', 'Roots & Cooking Veg', 'Chicken & Meat', 'Eggs', 'Soft Drinks & Water', 'Cleaning'].includes(p.sub) && p.pop > 22);
  function bulkBasket(c) {
    const lines = new Map();
    for (let i = int(4, 10); i > 0; i--) lines.set(pick(BULK), Math.max(2, Math.round(c.size * (0.6 + rand()))));
    return lines;
  }

  // ─── selling ───────────────────────────────────────────────────────────────
  const returnsDue = new Map(); // day number -> returns to process
  const writeOffs = B.map(() => []);
  const stats = { lost: 0, wasted: 0, revenue: [0, 0, 0] };
  const planReturn = (day, r) => {
    if (!returnsDue.has(day)) returnsDue.set(day, []);
    returnsDue.get(day).push(r);
  };

  function sell(b, t, d, date, customer, cashier, progress, mode) {
    const wish = customer && customer.trade ? bulkBasket(customer) : basket(b, customer);
    const lines = [];
    for (const [p, q] of wish) {
      if (!mode) wished[b][p.i] += q;
      let left = q;
      for (const x of [...shelfStock[b][p.i]]) {
        if (!left) break;
        const n = Math.min(left, x.qty);
        let disc = 0;
        const daysLeft = x.exp ? (Date.parse(x.exp) - Date.parse(date)) / DAY : 999;
        if (daysLeft <= 1 && p.shelf > 2 && t - (start + d * DAY) > 17 * HOUR) disc = 0.3; // evening markdown
        else if (p.tag === 'snack' && between(date, ...E.snackPromo)) disc = 0.15;
        else if (customer && customer.trade) disc = 0.03;
        else if (chance(0.03)) disc = 0.05;
        lines.push({ x, p, n, disc: r2(x.price * disc) });
        left -= n;
        if (!mode) take(x, n, t);
      }
      if (!mode) stats.lost += left;
    }
    if (!lines.length) return null;

    const id = uuid();
    const no = code('SAL');
    const at = iso(t);
    let gross = lines.reduce((a, l) => a + l.n * l.x.price, 0);
    const hpLine = !mode && customer && lines.find((l) => l.p.hp && l.n === 1);
    const hp = hpLine && chance(0.5) ? hpLine : null;
    if (hp) hp.disc = 0;

    // loyalty: one point takes one rupee off the first line, as at the till
    let redeemed = 0;
    if (!mode && customer && !customer.trade && !hp && customer.points >= 80 && chance(0.12)) {
      const l = lines[0];
      redeemed = Math.min(Math.floor(customer.points / 2), Math.floor(l.x.price * l.n * 0.4));
      redeemed -= redeemed % l.n;
      if (redeemed > 0) l.disc = redeemed / l.n;
    }
    const extras = [];
    if (!mode && lines.some((l) => l.x.price > 20000) && chance(0.6)) extras.push(['Home delivery & setup', 'service', 1, 1200, 2000]);
    else if (!mode && chance(0.022)) extras.push(['Reusable shopping bag', 'each', int(1, 2), 95, 150]);
    gross += extras.reduce((a, x) => a + x[2] * x[4], 0);
    gross = r2(gross);
    const discount = r2(lines.reduce((a, l) => a + l.n * l.disc, 0));
    const total = r2(gross - discount);

    let method;
    if (mode) method = null;
    else if (hp) method = 'bank';
    else if (customer && customer.trade) method = customer.unpaid > 9 ? 'cash' : chance(0.6) ? 'credit' : chance(0.6) ? 'cheque' : 'bank';
    else if (customer && total > 5000 && customer.card > 0.97) method = 'credit';
    else {
      // cards grow from about a third of the bills to about half over the year
      const size = total > 15000 ? 0.32 : total > 5000 ? 0.16 : total < 800 ? -0.2 : 0;
      method = (customer ? customer.card * 0.5 + rand() * 0.5 : rand()) < 0.33 + 0.14 * progress + size ? 'bank' : 'cash';
    }

    // decide now whether goods come back, so the bill can be written once
    let status = mode || 'completed';
    let back = null;
    const fraud = cashier === FRAUD && date >= E.refundFraud && !customer && method === 'cash' && total > 1200 && total < 9000 && chance(0.12);
    if (!mode && !hp && (method === 'cash' || method === 'bank') && (fraud || (chance(0.006) && !(customer && customer.trade)))) {
      const later = fraud || chance(0.4) ? 0 : int(1, 6);
      const when = later ? start + (d + later) * DAY + (10 + rand() * 8) * HOUR : t + int(15, 55) * 60000;
      if (when < cutoff && calendar(dateOf(when)) > 0 && !(b === 1 && dateOf(when) === E.flood[1]) && dateOf(when) === dateOf(start + (d + later) * DAY)) {
        const line = pick(lines);
        const full = fraud || (chance(0.3) && !extras.length);
        const chosen = full && !extras.length ? lines.map((l) => [l, l.n]) : [[line, chance(0.8) ? 1 : line.n]];
        const all = !extras.length && chosen.length === lines.length && chosen.every(([l, n]) => n === l.n);
        status = all ? 'returned' : 'partially_returned';
        const [reason, condition] = fraud ? ['Customer changed their mind', 'good'] : pick(line.p.perishable ? [['Not fresh', 'damaged'], ['Spoiled', 'expired'], ['Bought by mistake', 'good']] : [['Customer changed their mind', 'good'], ['Wrong item purchased', 'good'], ['Packaging damaged', 'damaged'], ['Item not working', 'defective']]);
        back = { b, id, no, t: when, customer, method, chosen, reason, condition, by: fraud ? cashier : MANAGER[b] };
        planReturn(d + later, back);
      }
    }

    const waiting = !mode && t > cutoff - 12 * 60000;
    emit('sales', id, no, BIZ, branchIds[b], customer && customer.id, total, discount, gross, method, status, at,
      mode || waiting ? 'pending' : 'checked_out', mode || waiting ? null : cashier, mode || waiting ? null : iso(t + 2 * 60000), cashier, at, back ? iso(back.t) : at);
    for (const l of lines) {
      emit('sales_items', uuid(), id, l.x.id, l.p.id, l.n, l.disc, l.x.price);
      if (!mode) move(b, l.p, 'sale', 'out', l.n, 'sale', id, `Sale ${no}`, t, cashier);
    }
    for (const x of extras) emit('non_stock_sale_items', uuid(), id, x[0], x[1], x[2], x[3], 0, x[4], cashier, at, at);
    if (mode) return null;
    stats.revenue[b] += total;

    const reason = `Sale ${no}`;
    if (method === 'cash') cashTx(b, 'in', total, customer ? 'customer' : null, customer && customer.id, reason, cashier, t, 'SAL');
    else if (method === 'bank') {
      const financed = hp ? r2(hp.x.price - r2(hp.x.price * 0.2)) : 0;
      bankTx(b, 'credit', r2(total - financed), 'sale', id, reason, cashier, t, 'SAL');
    } else if (method === 'credit') {
      addCredit(b, 'receivable', total, 'customer', customer.id, t, pick([14, 21, 30]), cashier, { customer, habit: customer.trade ? customer.habit + int(-3, 4) : chance(0.06) ? Infinity : int(-9, 12), day: d });
      if (customer.trade && d >= customer.stopsPaying) customer.unpaid++;
    } else addCheque(b, 'in', total, reason, t, int(2, 14), cashier, { bounces: chance(0.04) });

    if (customer) {
      if (redeemed > 0) {
        customer.points -= redeemed;
        customer.redeemed += redeemed;
        emit('loyalty_points_history', uuid(), ref('RDPT', t), customer.loyaltyId, customer.id, 'redeem', redeemed, 'Points redeemed on sale', cashier, at);
      }
      const earned = Math.floor(total / 1000);
      if (earned > 0) {
        customer.points += earned;
        emit('loyalty_points_history', uuid(), `PNT-SAL-${id.slice(-8)}`, customer.loyaltyId, customer.id, 'earn', earned, reason, cashier, at);
      }
      customer.last = t;
    }
    if (hp) {
      const price = hp.x.price;
      const terms = hpTerms(price);
      const c = { id: uuid(), code: code('HP'), b, saleId: id, customer, plan: plans.get(hp.p), p: hp.p, x: hp.x, price, ...terms, status: 'active', paid: 0, t, upd: t, by: cashier, habit: int(0, 99) };
      c.payments = buildSchedule(c.id, BIZ, terms.emi, terms.months, new Date(t)).map((y) => ({ id: uuid(), n: y.payment_number, due: y.due_date, status: 'pending' }));
      contracts.push(c);
    }
    return id;
  }
  const hpTerms = (price) => {
    const down = r2(price * 0.2);
    const months = price > 100000 ? 12 : 6;
    const rate = price > 100000 ? 12 : 8;
    const emi = calculateMonthlyPayment(price - down, rate, months);
    return { down, months, rate, emi, payable: calculateTotalPayable(down, emi, months) };
  };
  const plans = new Map();
  for (const p of products.filter((x) => x.hp)) {
    const h = hpTerms(p.price);
    plans.set(p, uuid());
    emit('installment_plans', plans.get(p), code('PLAN'), BIZ, p.id, p.price, h.down, h.months, h.rate, h.emi, h.payable, true, OWNER, masterAt, masterAt);
  }

  function takeReturn(r) {
    const id = uuid();
    const rtn = code('RTN');
    const at = iso(r.t);
    const total = r2(r.chosen.reduce((a, [l, n]) => a + n * r2(l.x.price - l.disc), 0));
    let method = r.method === 'bank' ? 'bank_transfer' : 'cash';
    if (r.customer && chance(0.2)) method = 'credit_note';
    emit('sales_returns', id, rtn, r.id, BIZ, branchIds[r.b], r.customer && r.customer.id, r.reason, at, total, method, 'processed', 'approved', r.by, at, at);
    for (const [l, n] of r.chosen) {
      emit('sales_return_items', uuid(), id, l.x.id, l.p.id, l.p.id, n, r2(l.x.price - l.disc), r.reason, r.condition, r.by, at, at);
      move(r.b, l.p, 'adjustment', 'in', n, 'sales_return', id, `Return of Sale ${r.no} — ${r.condition}`, r.t, r.by);
      putBack(l.x, n, r.t);
      if (r.condition !== 'good') writeOffs[r.b].push([l.x, n]);
    }
    const reason = `Refund for Return ${rtn}`;
    if (total <= 0) return;
    if (method === 'cash') cashTx(r.b, 'out', total, r.customer ? 'customer' : null, r.customer && r.customer.id, reason, r.by, r.t, 'RFND');
    else if (method === 'bank_transfer') bankTx(r.b, 'debit', total, 'sales_return', id, reason, r.by, r.t, 'RFND');
    else addCredit(r.b, 'payable', total, 'customer', r.customer.id, r.t, 365, r.by, { useAfter: int(3, 25) });
  }

  // ─── stock adjustments ─────────────────────────────────────────────────────
  /** items: [batch, quantity, 'decrease' | 'increase'] */
  function adjust(b, type, reason, items, t, { decision = 'approved', to } = {}) {
    if (!items.length) return;
    const id = uuid();
    const done = decision === 'approved';
    const t2 = t + 25 * 60000;
    const loss = done && (type === 'expired_disposal' || type === 'damage_write_off') ? r2(items.reduce((a, [x, n]) => a + n * x.cost, 0)) : 0;
    stats.wasted += loss;
    emit('stock_adjustments', id, code('ADJ'), BIZ, branchIds[b], type, to === undefined ? null : branchIds[to], reason, loss, decision, MANAGER[b], done ? iso(t2) : null, done ? OWNER : null, iso(t), iso(decision === 'pending' ? t : t2));
    for (const [x, n, dir] of items) {
      emit('stock_adjustment_items', uuid(), id, x.p.id, x.id, n, dir, x.cost);
      if (!done) continue;
      if (type === 'branch_transfer') {
        const mv = ref('MOV-ADJ', t2);
        code('MVT'); code('MVT'); // the app numbers movements by counting rows
        move(b, x.p, 'transfer', 'out', n, 'stock_adjustment', id, reason, t2, OWNER, mv);
        move(to, x.p, 'transfer', 'in', n, 'stock_adjustment', id, `Transferred in from branch ${branchIds[b]}`, t2, OWNER, mv);
        take(x, n, t2);
        receive(to, x.p, n, x.cost, x.price, x.min, x.last, x.exp, t2);
      } else {
        code('MVT');
        move(b, x.p, 'adjustment', dir === 'decrease' ? 'out' : 'in', n, 'stock_adjustment', id, `[${type}] ${reason}`, t2, OWNER, ref('MOV-ADJ', t2));
        if (dir === 'decrease') take(x, n, t2);
        else putBack(x, n, t2);
      }
    }
  }
  const someBatch = (b, test, min = 4) => {
    for (let i = 0; i < 200; i++) {
      const p = pick(products);
      const x = test(p) && shelfStock[b][p.i].find((y) => y.qty >= min);
      if (x) return x;
    }
    return null;
  };

  // ─── opening day: learn expected demand, then fill the shelves ─────────────
  // long-life goods are dated to the 15th or the month end, so deliveries share batches
  const expiry = (ms, shelf) => {
    const date = dateOf(ms);
    if (shelf <= 30) return date;
    const [y, m, dd] = date.split('-').map(Number);
    return dd <= 15 ? `${date.slice(0, 8)}15` : new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  };
  const lineItem = (p, qty, t, d, date) => {
    const cost = costAt(p, d, date);
    const price = priceAt(p, d, date);
    const life = p.shelf > 30 ? Math.round(p.shelf * (0.8 + rand() * 0.2)) : p.shelf;
    return { p, qty, cost, price, min: r2(Math.max(cost, price * 0.9)), last: r2(price * 0.95), exp: p.shelf ? expiry(t + life * DAY, p.shelf) : null };
  };
  {
    const date = dateOf(start);
    prepareDay(date, 0);
    const cal = calendar(date);
    for (const b of B) {
      const N = 4000;
      for (let i = 0; i < N; i++) for (const [p, q] of basket(b, null)) wished[b][p.i] += q;
      for (const p of products) {
        const seasonal = season(p, date, 0);
        demand[b][p.i] = seasonal ? (wished[b][p.i] / N) * BASE_BILLS[b] * scale * 1.08 / seasonal : 0;
        wished[b][p.i] = 0;
      }
      free[b] = { cash: cash[b], bank: banks[b].balance };
      for (const sup of suppliers) {
        const items = [];
        for (const p of sup.products) {
          if (p.perishable || p.tag === 'launch') continue; // short-dated goods arrive on the first morning
          const daily = demand[b][p.i] * cal * season(p, date, 0);
          const q = p.tag === 'dead' ? [26, 14, 12][b] : Math.ceil(daily * (sup.every + 5) + 2);
          items.push(lineItem(p, q, opening + 9 * HOUR, 0, date));
        }
        if (items.length) order(b, sup, items, opening + (9 + rand() * 6) * HOUR, 'received', 0, date);
      }
    }
  }

  function restock(b, d, date, t0) {
    const progress = d / days;
    for (const sup of suppliers) {
      const twice = b === 0 && date === E.duplicateOrder && sup.name === 'SparkHome Lanka';
      if (!twice && sup.every > 1 && (d + sup.i * 2 + b) % sup.every !== 0) continue;
      const items = [];
      for (const p of sup.products) {
        if (p.tag === 'dead' || (p.tag === 'launch' && date < E.launch)) continue;
        if (p.tag === 'milkpowder' && between(date, ...E.milkShortage)) continue;
        if (!p.perishable && chance(0.025)) continue; // forgotten
        const life = p.shelf || 999;
        const cover = sup.every + (life > 30 ? 5 : life > 8 ? 1.5 : 0);
        let need = 0;
        for (let k = 0; k < Math.ceil(cover); k++) {
          const day = dateOf(t0 + k * DAY);
          need += demand[b][p.i] * (0.2 + 0.8 * calendar(day)) * season(p, day, progress) * Math.min(1, cover - k);
        }
        if (p.tag === 'launch' && date < dateOf(Date.parse(E.launch) + 21 * DAY)) need = Math.max(need, 12 * cover * [1, 0.6, 0.4][b]);
        const safety = (life <= 3 ? 0.3 : life <= 8 ? 0.7 : 1.5) * Math.sqrt(need) + (life <= 3 ? 0 : 1);
        let target = need + safety;
        if (b === 2 && p.category === 'Bakery' && date >= E.bakeryOverorder) target *= 1.7;
        let q = Math.ceil(target - onHand(b, p));
        if (q <= 0 || (life > 30 && q < target * 0.15)) continue;
        if (q > 60) q = Math.ceil(q / 12) * 12;
        else if (q > 15) q = Math.ceil(q / 6) * 6;
        items.push(lineItem(p, q, t0 + 6 * HOUR, d, date));
      }
      if (!items.length) continue;
      const t = t0 + (5.7 + rand() * 0.5) * HOUR; // after 05:30, so the UTC date is the same day
      order(b, sup, items, t, 'received', d, date);
      if (twice) order(b, sup, items.map((x) => ({ ...x })), t + 9 * 60000, 'received', d, date);
    }
  }

  // ─── money due ─────────────────────────────────────────────────────────────
  function settle(d, date, t0) {
    const time = () => t0 + (10 + rand() * 6) * HOUR;
    for (const c of credits) {
      if (c.status === 'settled') continue;
      const t = time();
      if (t > cutoff || t < c.at) continue;
      const late = (t0 + TZ - Date.parse(c.due)) / DAY;
      const left = r2(c.amount - c.paid);
      if (c.type === 'payable') {
        if (c.party === 'customer') {
          if (t0 - c.at > c.useAfter * DAY && free[c.b].cash - left > 200000) payCredit(c, left, t, false);
        } else if (late >= -2) {
          const how = canPay(c.b, left);
          if (how) payCredit(c, left, t, how === 'bank');
        }
      } else {
        const cu = c.customer;
        if (cu.trade && c.day >= cu.stopsPaying) continue;
        if (late >= c.habit) payCredit(c, left, t, cu.trade || chance(0.5));
        else if (late === 0 && c.habit > 7 && c.habit < 99 && c.status === 'active') payCredit(c, r2(left * 0.4), t, chance(0.5));
      }
    }
    for (const q of cheques) {
      if (q.status !== 'issued' || q.due >= date) continue;
      const t = time();
      if (t > cutoff) continue;
      if (q.dir === 'out' && free[q.b].bank - q.amount < 100000) continue;
      q.upd = t;
      if (q.bounces) {
        q.status = 'bounced';
        continue;
      }
      q.status = 'cleared';
      bankTx(q.b, q.dir === 'in' ? 'credit' : 'debit', q.amount, 'cheque_cleared', q.id, `Cheque ${q.no} Cleared`, q.by, t, 'BX-CHQ');
    }
    for (const c of contracts) {
      if (c.status !== 'active') continue;
      const y = c.payments[c.paid];
      if (!y || y.due > date) continue;
      const late = (Date.parse(date) - Date.parse(y.due)) / DAY;
      const t = time();
      if (t > cutoff) continue;
      if (c.habit < 7 && c.paid >= 2) {
        // stopped paying; written off after four months
        if (late > 120) {
          c.status = 'defaulted';
          c.upd = t;
        }
        continue;
      }
      if (late < (c.habit < 25 ? c.habit : c.habit % 4)) continue;
      y.method = c.habit % 3 ? 'cash' : 'bank';
      const why = `Installment #${y.n} for contract ${c.code}`;
      y.ref = y.method === 'cash' ? cashTx(c.b, 'in', c.emi, 'customer', c.customer.id, why, MANAGER[c.b], t, 'INST') : bankTx(c.b, 'credit', c.emi, 'installment_payment', y.id, why, MANAGER[c.b], t, 'INST');
      Object.assign(y, { status: 'paid', at: t });
      c.paid++;
      c.upd = t;
      if (c.paid === c.payments.length) c.status = 'completed';
    }
  }

  function expenses(b, date, t0) {
    const month = new Date(`${date}T00:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const md = date.slice(5);
    const pay = (reason, amount, ledger, hour) => {
      const t = t0 + (hour + rand()) * HOUR;
      if (t > cutoff) return;
      if (ledger === 'bank' && free[b].bank - amount < 50000) ledger = 'cash';
      if (ledger === 'bank') bankTx(b, 'debit', amount, 'expense', null, reason, MANAGER[b], t, 'BNK');
      else if (free[b].cash - amount > 20000) cashTx(b, 'out', amount, 'other', null, reason, MANAGER[b], t, 'CSH');
      else throw new Error(`branch ${b} cannot pay ${reason} on ${date}`);
    };
    for (const [dom, reason, amounts, ledger] of EXPENSES) {
      if (+date.slice(8) !== dom) continue;
      const varies = /bill|Transport/.test(reason);
      const heat = reason.startsWith('Electricity') && ['03', '04', '05'].includes(date.slice(5, 7)) ? 1.14 : 1;
      let amount = amounts[b] * (varies ? (0.92 + rand() * 0.16) * heat : 1);
      if (b === 2 && reason.startsWith('Marketing') && date >= E.competitor && date < '2026-12-01') amount *= 4;
      pay(`${reason} - ${month}`, Math.round(amount / 100) * 100, ledger, 9);
    }
    if (md === '04-08' || md === '12-16') pay(`Staff festival bonus - ${month}`, [1200000, 700000, 520000][b], 'bank', 10);
    if (b === 0 && date === E.powerCut) pay('Generator repair after power failure', 485000, 'bank', 13);
    if (b === 1 && date === '2026-11-12') pay('Flood cleaning and repairs', 920000, 'bank', 11);
    if (b === 0 && date === '2026-03-11') pay('Cold room compressor repair', 640000, 'bank', 11);
    if (chance(0.22)) pay(`Petty cash - ${pick(['cleaning supplies', 'stationery', 'minor repairs', 'staff refreshments', 'till rolls', 'fuel'])}`, int(8, 140) * 100, 'cash', 15);
  }

  // ─── the year ──────────────────────────────────────────────────────────────
  const regulars = B.map(() => []);
  for (const c of customers) if (!c.trade) regulars[c.b].push(c);
  const hourOf = () => {
    const r = rand();
    return r < 0.26 ? 9.8 + gauss() * 1.1 : r < 0.76 ? 18.2 + gauss() * 1.35 : 7 + rand() * 15;
  };
  for (let d = 0; d <= days; d++) {
    const t0 = start + d * DAY;
    const date = dateOf(t0);
    const progress = d / days;
    const cal = calendar(date);
    prepareDay(date, progress);
    for (const b of B) free[b] = { cash: cash[b], bank: banks[b].balance };
    const openToday = B.map((b) => cal > 0 && shock(b, date, progress) > 0);

    for (const b of B) {
      if (!openToday[b]) continue;
      const t = t0 + 5.55 * HOUR;
      if (t + 1.5 * HOUR > cutoff) continue;
      const expired = shelfStock[b].flat().filter((x) => x.exp && x.exp <= date);
      adjust(b, 'expired_disposal', 'Expired stock removed from shelves', expired.map((x) => [x, x.qty, 'decrease']), t);
      const damaged = [];
      for (const [x, n] of writeOffs[b]) {
        const q = Math.min(n, x.qty - damaged.filter((y) => y[0] === x).reduce((a, y) => a + y[1], 0));
        if (q > 0) damaged.push([x, q, 'decrease']);
      }
      writeOffs[b] = [];
      const merged = [...new Set(damaged.map((y) => y[0]))].map((x) => [x, damaged.filter((y) => y[0] === x).reduce((a, y) => a + y[1], 0), 'decrease']);
      adjust(b, 'damage_write_off', 'Customer returns not fit for sale', merged, t + 10 * 60000);
      restock(b, d, date, t0);
    }

    // new members join at the till
    const bills = [];
    for (const b of B) {
      if (!openToday[b]) continue;
      const closes = t0 + closingHour(b, date) * HOUR;
      const n = Math.round(BASE_BILLS[b] * scale * cal * shock(b, date, progress) * (1 + gauss() * 0.06));
      for (let i = 0; i < n; i++) {
        let h = hourOf();
        if (h < 7 || h >= 21.95) h = 7 + rand() * 14.9;
        const t = Math.floor(t0 + h * HOUR);
        if (t < closes && t < cutoff) bills.push({ t, b });
      }
      const joins = Math.round([1.6, 1.1, 0.6][b] * scale * 2 * rand());
      for (let i = 0; i < joins; i++) {
        const t = t0 + (8 + rand() * 12) * HOUR;
        if (t < cutoff && t < closes) regulars[b].push(addCustomer(b, t));
      }
      for (const c of traders) {
        const t = t0 + (7.5 + rand() * 4) * HOUR;
        if (c.b === b && t < cutoff && chance(1 / c.everyDays)) bills.push({ t, b, c });
      }
    }
    bills.sort((x, y) => x.t - y.t);
    const active = B.map((b) => regulars[b].filter((c) => c.leaves > t0));
    const weights = active.map((list) => {
      let a = 0;
      return list.map((c) => (a += c.weight));
    });
    for (const { t, b, c } of bills) {
      const shift = (t - t0) / HOUR < 14.5 ? 0 : 1;
      const team = CASHIERS[b].filter((_, i) => (i + d) % 2 === shift || CASHIERS[b].length < 4);
      const cashier = pick(team.length ? team : CASHIERS[b]);
      let customer = c || null;
      if (!customer && chance(0.46)) {
        customer = active[b][search(weights[b], rand() * weights[b][weights[b].length - 1])];
        if (customer.at > t) customer = null;
      }
      sell(b, t, d, date, customer, cashier, progress, chance(0.0003) ? 'cancelled' : undefined);
    }
    for (const r of returnsDue.get(d) || []) takeReturn(r);
    returnsDue.delete(d);

    settle(d, date, t0);
    for (const b of B) {
      expenses(b, date, t0);
      const late = t0 + 20 * HOUR;
      if (!openToday[b] || late > cutoff) continue;
      if (chance(0.22)) {
        const x = someBatch(b, (p) => p.price < 5000);
        if (x) adjust(b, 'damage_write_off', pick(['Damaged in storage', 'Broken on the shelf', 'Torn packaging', 'Chiller failure']), [[x, int(1, 4), 'decrease']], late);
      }
      if (date.slice(8) === String(26 + b)) {
        const items = new Map();
        for (let i = 0; i < 7; i++) {
          const x = someBatch(b, (p) => p.price < 5000 && !p.perishable, 8);
          if (x) items.set(x, [x, int(1, 4), chance(0.25) ? 'increase' : 'decrease']);
        }
        // small, valuable goods go missing in Colombo
        if (b === 0) {
          for (const name of ['Razor (2 pack)', 'Dark Chocolate Bar 100g', 'Deodorant Spray 150ml']) {
            const x = shelfStock[b][byName[name].i].find((y) => y.qty >= 6);
            if (x) items.set(x, [x, int(3, 6), 'decrease']);
          }
        }
        adjust(b, 'audit_correction', 'Monthly stock count', [...items.values()], late);
      }
    }
    if (d % 12 === 7 && t0 + 20.5 * HOUR < cutoff && openToday.every(Boolean)) {
      const to = 1 + (Math.floor(d / 12) % 2);
      const items = new Map();
      for (let i = 0; i < 4; i++) {
        const x = someBatch(0, (p) => !p.perishable && p.price < 20000, 20);
        if (x) items.set(x, [x, int(5, 12), 'decrease']);
      }
      adjust(0, 'branch_transfer', `Stock balancing: Colombo to ${['', 'Negombo', 'Galle'][to]}`, [...items.values()], t0 + 20.5 * HOUR, { to });
    }
    // faulty goods go back to the supplier (the app only accepts batches without an expiry date here)
    if (d % 9 === 4 && t0 + 20 * HOUR < cutoff) supplierReturn(d, t0 + 16 * HOUR, d % 45 === 40 ? 'rejected' : 'approved');

    for (const b of B) {
      const f = cal * (openToday[b] ? 1 : 0);
      for (const p of products) {
        const sea = season(p, date, progress);
        if (f > 0 && sea > 0 && d < days) demand[b][p.i] += (p.pop < 5 ? 0.04 : 0.12) * (wished[b][p.i] / (f * sea) - demand[b][p.i]);
        wished[b][p.i] = 0;
      }
    }
    if (d % 60 === 0 || d === days) log(`${date}: ${counts.sales} bills, ${counts.sales_items} lines, cash ${cash.map((v) => (v / 1e6).toFixed(1))}M, bank ${banks.map((v) => (v.balance / 1e6).toFixed(1))}M`);
  }

  function supplierReturn(d, t, decision) {
    const options = purchases.filter((p) => p.status === 'received' && t - p.at < 25 * DAY && t > p.at).flatMap((po) => po.items.filter((x) => !x.exp && x.batch && x.batch.qty >= 3).map((x) => [po, x]));
    if (!options.length) return;
    // CareLine sends far more faulty goods than the others
    const bad = options.filter(([po]) => po.sup.name === 'CareLine Distributors');
    const [po, x] = pick(bad.length && chance(0.6) ? bad : options);
    const n = int(1, 3);
    const id = uuid();
    const at = iso(t);
    const t2 = t + 2 * HOUR;
    const condition = pick(['defective', 'damaged']);
    emit('purchase_returns', id, `PRT-${dateOf(t).replace(/-/g, '')}-${po.b + 1}${String(int(10, 99))}`, po.id, po.sup.id, at, r2(n * x.cost), pick(['Defective units from the factory', 'Wrong item delivered', 'Damaged on arrival']), decision, MANAGER[po.b], at, iso(decision === 'pending' ? t : t2));
    emit('purchase_return_items', uuid(), id, x.p.id, n, x.cost, condition, MANAGER[po.b], at, at);
    if (decision !== 'approved') return;
    move(po.b, x.p, 'purchase', 'out', n, 'purchase_return', id, 'Purchase Return', t2, null);
    take(x.batch, n, t2);
    po.status = 'partially_returned';
    po.upd = t2;
  }

  // ─── work in progress, so every approval screen has something to act on ────
  {
    const t0 = start + days * DAY;
    const y = t0 - 4 * HOUR; // last evening
    for (const [b, i, status] of [[0, 7, 'ordered'], [0, 11, 'ordered'], [1, 10, 'ordered'], [2, 8, 'ordered'], [1, 15, 'draft'], [0, 16, 'draft'], [2, 12, 'cancelled'], [1, 9, 'cancelled']]) {
      const sup = suppliers[i];
      order(b, sup, sup.products.filter((p) => p.tag !== 'dead').slice(0, 6).map((p) => lineItem(p, 24, t0, days, today)), y + i * 60000, status, days, today);
    }
    prepareDay(today, 1);
    for (let i = 0; i < 6; i++) sell(i % 3, cutoff - int(3, 80) * 60000, days, today, pick(regulars[i % 3].filter((c) => c.at < t0)), CASHIERS[i % 3][0], 1, 'draft');
    for (const [b, type, reason] of [[0, 'damage_write_off', 'Bottles broken on the shelf'], [1, 'audit_correction', 'Count difference found this week'], [2, 'damage_write_off', 'Torn packaging'], [0, 'damage_write_off', 'Reported twice by mistake']]) {
      const x = someBatch(b, (p) => !p.perishable && p.price < 3000, 8);
      adjust(b, type, reason, [[x, int(2, 5), 'decrease']], y - int(0, 60) * 60000, { decision: reason.startsWith('Reported') ? 'rejected' : 'pending' });
    }
    for (let i = 0; i < 2; i++) supplierReturn(days, y - i * HOUR, 'pending');
  }

  // ─── rows whose final state is only known at the end ───────────────────────
  const lastAt = iso(cutoff);
  const badge = (p) => (p >= 1000 ? 'diamond' : p >= 500 ? 'platinum' : p >= 250 ? 'gold' : p >= 100 ? 'bronze' : p >= 20 ? 'silver' : null);
  for (const c of customers) {
    const at = iso(c.at);
    emit('customers', c.id, c.code, BIZ, branchIds[c.b], c.name, c.phone, c.email, c.address, badge(c.points + c.redeemed), at, MANAGER[c.b], iso(Math.max(c.last, c.at)));
    emit('loyalty_points', c.loyaltyId, c.id, BIZ, c.points, c.redeemed, at, iso(Math.max(c.last, c.at)));
  }
  for (const b of banks) {
    emit('banks', b.id, code('BNK'), BIZ, branchIds[b.b], `20040010${5100 + b.b * 131}`, 'Harvest Lane Retail (Pvt) Ltd', ['National Savings & Trade Bank', 'Coastal Trust Bank', 'Southern Development Bank'][b.b], ['Borella', 'Negombo', 'Galle'][b.b], ['011', '024', '037'][b.b], 'current', b.balance, true, true, true, OWNER, iso(opening + 6 * HOUR), lastAt);
  }
  for (const x of allBatches) emit('current_stocks', x.id, BIZ, branchIds[x.b], x.p.id, x.exp, x.cost, x.price, x.min, x.last, x.qty, iso(x.at), iso(x.upd));
  for (const p of purchases) emit('purchases', p.id, p.no, BIZ, branchIds[p.b], p.sup.id, p.total, p.discount, p.gross, p.status, iso(p.at), p.by, iso(p.at), iso(p.upd));
  for (const c of credits) emit('credits', c.id, c.code, BIZ, branchIds[c.b], c.type, c.amount, c.party, c.partyId, c.status, c.start, c.due, c.by, iso(c.at), iso(c.upd));
  for (const q of cheques) emit('cheques', q.id, q.no, BIZ, branchIds[q.b], banks[q.b].id, q.issued, q.due, q.amount, q.status, q.dir, q.reason, q.by, iso(q.at), iso(q.upd));
  for (const c of contracts) {
    const at = iso(c.t);
    emit('installment_contracts', c.id, c.code, BIZ, branchIds[c.b], c.saleId, c.customer.id, c.plan, c.p.id, c.x.id, c.price, c.down, r2(c.price - c.down), c.months, c.rate, c.emi, c.payable, c.paid, c.status, at, c.by, at, iso(c.upd));
    for (const y of c.payments) emit('installment_payments', y.id, BIZ, c.id, y.n, y.due, c.emi, y.status, y.at ? iso(y.at) : null, y.at ? c.emi : null, y.method, y.ref, at, iso(y.at || c.t));
  }
  for (const o of Object.values(out)) {
    if (o.buf.length) fs.writeSync(o.fd, `${o.buf.join('\n')}\n`);
    fs.closeSync(o.fd);
  }
  return { counts, stats, from: dateOf(start), to: today, opening: dateOf(opening), cash, bank: banks.map((b) => b.balance) };
}

module.exports = { generate, TABLES };
