'use strict';
/**
 * Business data for the PeekERP demo (see demo-data.js). All names are fictional.
 */
const { STAFF, OWNER_LOGIN, api, rowsOf, dataOf, idOf, actAs, ctx, rand, int, pick, chance, round2, log } = require('./demo-data');
const db = require('./demo-data-db');

// ─── catalogue ──────────────────────────────────────────────────────────────
// [name, unit, sellingPrice (LKR), kind, brand]   kind drives basket behaviour
const CATALOGUE = {
  'Rice & Grains': [
    ['Samba Rice 5kg', 'pack', 1450, 'staple', 'GoldenGrain'],
    ['Basmati Rice 2kg', 'pack', 1890, 'staple', 'GoldenGrain'],
    ['Red Raw Rice 5kg', 'pack', 1320, 'staple', 'GoldenGrain'],
    ['Wheat Flour 1kg', 'pack', 340, 'staple', 'MillPride'],
    ['Red Lentils (Dhal) 1kg', 'pack', 520, 'staple', 'MillPride'],
    ['Sugar 1kg', 'pack', 295, 'staple', 'MillPride'],
  ],
  Beverages: [
    ['Ceylon Black Tea 400g', 'pack', 980, 'grocery', 'PureLeaf Estates'],
    ['Green Tea Bags (50)', 'box', 750, 'grocery', 'PureLeaf Estates'],
    ['Instant Coffee 200g', 'jar', 1650, 'grocery', 'Kafe Royale'],
    ['Orange Juice 1L', 'bottle', 690, 'grocery', 'SunSip'],
    ['Mineral Water 1.5L', 'bottle', 120, 'grocery', 'SunSip'],
    ['Ginger Beer 1.5L', 'bottle', 380, 'grocery', 'SunSip'],
  ],
  'Dairy & Bakery': [
    ['Full Cream Milk Powder 400g', 'pack', 1180, 'grocery', 'FreshFarm'],
    ['Fresh Milk 1L', 'pack', 520, 'grocery', 'FreshFarm'],
    ['Set Yoghurt 80g', 'cup', 85, 'grocery', 'FreshFarm'],
    ['Cheddar Cheese 200g', 'pack', 1250, 'grocery', 'FreshFarm'],
    ['Butter 200g', 'pack', 890, 'grocery', 'FreshFarm'],
    ['Sandwich Bread 450g', 'loaf', 260, 'grocery', 'Oven Gold'],
    ['Cream Crackers 500g', 'pack', 470, 'grocery', 'Oven Gold'],
  ],
  'Spices & Cooking': [
    ['Coconut Oil 1L', 'bottle', 780, 'grocery', 'Island Spice Co'],
    ['Chilli Powder 250g', 'pack', 420, 'grocery', 'Island Spice Co'],
    ['Curry Powder 250g', 'pack', 450, 'grocery', 'Island Spice Co'],
    ['Turmeric Powder 100g', 'pack', 210, 'grocery', 'Island Spice Co'],
    ['Coconut Milk Powder 300g', 'pack', 560, 'grocery', 'Island Spice Co'],
    ['Soy Sauce 300ml', 'bottle', 330, 'grocery', 'Island Spice Co'],
  ],
  'Personal Care': [
    ['Herbal Shampoo 400ml', 'bottle', 990, 'household', 'Sparkle'],
    ['Toothpaste 120g', 'tube', 340, 'household', 'Sparkle'],
    ['Bath Soap 100g (4 pack)', 'pack', 560, 'household', 'Sparkle'],
    ['Body Lotion 400ml', 'bottle', 1350, 'household', 'Sparkle'],
    ['Hand Wash 250ml', 'bottle', 420, 'household', 'Sparkle'],
  ],
  Household: [
    ['Dishwash Liquid 500ml', 'bottle', 380, 'household', 'CleanPro'],
    ['Laundry Powder 1kg', 'pack', 720, 'household', 'CleanPro'],
    ['Floor Cleaner 1L', 'bottle', 540, 'household', 'CleanPro'],
    ['Tissue Rolls (10 pack)', 'pack', 890, 'household', 'CleanPro'],
    ['Garbage Bags (30)', 'pack', 360, 'household', 'CleanPro'],
  ],
  Electronics: [
    ['32" HD Smart TV', 'unit', 72500, 'durable', 'Voltix'],
    ['43" 4K Smart TV', 'unit', 128000, 'durable', 'Voltix'],
    ['Smartphone A15 128GB', 'unit', 54900, 'durable', 'Novaphone'],
    ['Smartphone X Pro 256GB', 'unit', 149000, 'durable', 'Novaphone'],
    ['Bluetooth Speaker', 'unit', 8900, 'gadget', 'Voltix'],
    ['Wireless Earbuds', 'unit', 6500, 'gadget', 'Novaphone'],
    ['Power Bank 20000mAh', 'unit', 5400, 'gadget', 'Novaphone'],
    ['LED Bulb 12W (3 pack)', 'pack', 1350, 'gadget', 'Voltix'],
  ],
  'Home Appliances': [
    ['Double Door Refrigerator 260L', 'unit', 168000, 'durable', 'Kooler'],
    ['Front Load Washing Machine 7kg', 'unit', 139500, 'durable', 'Kooler'],
    ['Rice Cooker 1.8L', 'unit', 12900, 'gadget', 'HomeChef'],
    ['Electric Kettle 1.7L', 'unit', 6800, 'gadget', 'HomeChef'],
    ['Blender 1.5L', 'unit', 14500, 'gadget', 'HomeChef'],
    ['Standing Fan 16"', 'unit', 11900, 'gadget', 'Kooler'],
    ['Microwave Oven 25L', 'unit', 42500, 'durable', 'HomeChef'],
    ['Steam Iron', 'unit', 7400, 'gadget', 'HomeChef'],
  ],
};

const SUPPLIERS = [
  ['Lanka Grain Distributors', ['Rice & Grains']],
  ['Hill Country Beverages', ['Beverages']],
  ['Green Valley Dairies', ['Dairy & Bakery']],
  ['Spice Route Traders', ['Spices & Cooking']],
  ['Bright Living Distributors', ['Personal Care', 'Household']],
  ['Voltix Lanka (Pvt) Ltd', ['Electronics']],
  ['Kooler Appliances Lanka', ['Home Appliances']],
  ['Island Wholesale Mart', ['Rice & Grains', 'Spices & Cooking']],
  ['Coastal FMCG Supplies', ['Beverages', 'Household']],
  ['Northern Trade Centre', ['Dairy & Bakery', 'Personal Care']],
];

const FIRST = ['Nimal', 'Kasun', 'Saman', 'Chamari', 'Dilini', 'Ishara', 'Tharindu', 'Malini', 'Ruwan', 'Sanduni', 'Pradeep', 'Nadeesha', 'Kavinda', 'Hiruni', 'Mahesh', 'Anjali', 'Suresh', 'Priya', 'Arun', 'Kavitha', 'Rajesh', 'Thushara', 'Lahiru', 'Nirmala', 'Fathima', 'Mohamed', 'Ayesha', 'Rizwan', 'Shalini', 'Gayan', 'Dinesh', 'Yasodha', 'Sajith', 'Harini', 'Vithya', 'Senthil'];
const LAST = ['Perera', 'Fernando', 'Silva', 'Jayasinghe', 'Bandara', 'Wickramasinghe', 'Rathnayake', 'Dissanayake', 'Kumara', 'Herath', 'Gunawardena', 'Senanayake', 'Rajapaksha', 'Sivakumar', 'Thambirajah', 'Nadarajah', 'Mohamed', 'Hassan', 'Ekanayake', 'Weerasinghe'];
const CITIES = ['Colombo 05', 'Dehiwala', 'Nugegoda', 'Kandy', 'Peradeniya', 'Katugastota', 'Jaffna', 'Nallur', 'Chavakachcheri'];

// [pattern, sub-category] per category; the first match wins
const SUB_CATEGORIES = {
  'Rice & Grains': [[/Rice/, 'Rice'], [/./, 'Flour, Pulses & Sugar']],
  Beverages: [[/Tea|Coffee/, 'Tea & Coffee'], [/./, 'Juices & Soft Drinks']],
  'Dairy & Bakery': [[/Bread|Crackers/, 'Bakery'], [/./, 'Dairy']],
  'Spices & Cooking': [[/Powder \d+g|Turmeric/, 'Spices'], [/./, 'Oils & Cooking']],
  'Personal Care': [[/Soap|Hand Wash/, 'Soap & Hand Care'], [/./, 'Hair, Skin & Oral Care']],
  Household: [[/Liquid|Laundry|Floor/, 'Cleaning'], [/./, 'Paper & Disposables']],
  Electronics: [[/TV/, 'Televisions'], [/Smartphone/, 'Smartphones'], [/./, 'Accessories']],
  'Home Appliances': [[/Refrigerator|Washing|Microwave/, 'Large Appliances'], [/./, 'Small Appliances']],
};

// Monthly running costs per branch [Colombo, Kandy, Jaffna]: [day of month, reason, amounts, ledger]
const EXPENSES = [
  [1, 'Shop rent', [140000, 95000, 70000], 'bank'],
  [8, 'Internet & software', [12000, 9000, 9000], 'bank'],
  [15, 'Electricity bill', [46000, 31000, 24000], 'bank'],
  [18, 'Transport & delivery', [26000, 19000, 17000], 'cash'],
  [25, 'Staff salaries', [215000, 150000, 110000], 'bank'],
];
const OPENING_BALANCE = [9000000, 6500000, 5000000];
const OPENING_CASH = [600000, 400000, 300000];

// ─── helpers ────────────────────────────────────────────────────────────────
const DAY = 86400000;
const HOUR = 3600000;
const TZ = 5.5 * HOUR; // Sri Lanka, the demo business's timezone (independent of this machine)
const dateOf = (ms) => new Date(ms + TZ).toISOString().slice(0, 10);
const startOfDay = (date) => Date.parse(`${date}T00:00:00Z`) - TZ;
const isoAt = (dayStart, hour, minute) => new Date(dayStart + (hour * 60 + minute) * 60000).toISOString();
const costOf = (price, kind) => round2(price * (kind === 'durable' ? 0.82 : kind === 'gadget' ? 0.7 : 0.76));
/** Stable 0–99 number for a record, so a customer's habits survive re-runs. */
const habit = (uuid) => parseInt(uuid.slice(0, 6), 16) % 100;

const managerOf = (bi) => STAFF.find((s) => s.role === 'branch_manager' && s.branch === bi).email;
const cashierOf = (bi) => STAFF.find((s) => s.cashierBranch === bi).email;
async function as(email, branchId) {
  ctx.branchId = branchId;
  await actAs(email);
}

const problems = new Map();
let failuresInARow = 0;
/** Calls the API, counting failures instead of stopping the whole history. */
async function attempt(label, method, path, body) {
  const r = await api(method, path, body, { allowFail: true });
  if (!r.__error) {
    failuresInARow = 0;
    return r;
  }
  const key = `${label}: ${r.status} ${r.message || r.error?.message || r.raw || ''}`.slice(0, 160);
  problems.set(key, (problems.get(key) || 0) + 1);
  if (++failuresInARow >= 20) throw new Error(`giving up after 20 failed requests in a row. Last: ${key}`);
  return null;
}

async function listAll(path, key) {
  const out = [];
  for (let page = 1; page < 200; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const rows = rowsOf(await api('GET', `${path}${sep}page=${page}&limit=100`));
    out.push(...rows);
    if (rows.length < 100) break;
  }
  return key ? Object.fromEntries(out.map((x) => [x[key], x])) : out;
}

/** The day to start (or continue) the history from. */
async function historyStart(days) {
  const [[last]] = await db.sql("SELECT COALESCE(max(sold_at)::text, '') FROM sales WHERE status NOT IN ('draft', 'cancelled')");
  if (last) return startOfDay(dateOf(Date.parse(last.replace(' ', 'T').replace(/\+00$/, 'Z')) + DAY));
  return startOfDay(dateOf(Date.now())) - days * DAY;
}

// ─── PHASE 2: master data ───────────────────────────────────────────────────
let customerNo = 0;
async function createCustomer(bi, branchId) {
  // 720 distinct names; 341 is coprime with 720, so they come out mixed and never repeat
  const n = (customerNo * 341) % (FIRST.length * LAST.length);
  const first = FIRST[n % FIRST.length];
  const last = LAST[Math.floor(n / FIRST.length)];
  const i = customerNo++;
  const r = await attempt('customer', 'POST', '/customers', {
    name: `${first} ${last}`,
    phone: `+9477${String(1000000 + i * 7331).slice(-7)}`,
    email: `${first}.${last}${i}`.toLowerCase() + '@example.com',
    address: `${int(1, 250)} ${pick(['Temple Road', 'Main Street', 'Station Road', 'Lake Drive', 'Hill Street'])}, ${CITIES[bi * 3 + (i % 3)]}`,
    branch_id: branchId,
  });
  return r && idOf(dataOf(r));
}

async function phaseMaster({ branchIds }, days) {
  const opening = (await historyStart(days)) - DAY;
  await as(OWNER_LOGIN.email, branchIds[0]);

  // categories, sub-categories & brands
  const catByName = await listAll('/products/categories', 'name');
  const subByName = await listAll('/products/sub-categories', 'name');
  for (const name of Object.keys(CATALOGUE)) {
    if (!catByName[name]) catByName[name] = dataOf(await api('POST', '/products/categories', { name, description: `${name} department` }));
    for (const [, sub] of SUB_CATEGORIES[name]) {
      if (!subByName[sub]) subByName[sub] = dataOf(await api('POST', '/products/sub-categories', { name: sub, category_uuid: idOf(catByName[name]) }));
    }
  }
  const brandByName = await listAll('/products/brands', 'name');
  for (const name of new Set(Object.values(CATALOGUE).flat().map((p) => p[4]))) {
    if (!brandByName[name]) brandByName[name] = dataOf(await api('POST', '/products/brands', { name, description: `${name} products` }));
  }

  // products
  const productByName = await listAll('/products', 'name');
  const products = [];
  let skuN = 1000;
  for (const [cat, items] of Object.entries(CATALOGUE)) {
    for (const [name, unit, price, kind, brand] of items) {
      skuN++;
      let p = productByName[name];
      if (!p) {
        p = dataOf(
          await api('POST', '/products', {
            name,
            unit,
            category_uuid: idOf(catByName[cat]),
            sub_category_uuid: idOf(subByName[SUB_CATEGORIES[cat].find(([re]) => re.test(name))[1]]),
            brand_uuid: idOf(brandByName[brand]),
            sku: `PM-${skuN}`,
            barcode: `479${String(1000000000 + skuN * 7919).slice(-10)}`,
            description: `${brand} ${name}`,
            low_stock_threshold: kind === 'durable' ? 2 : kind === 'gadget' ? 5 : 15,
            is_expiry_enabled: kind === 'grocery' || kind === 'staple',
            expiry_alert_days: kind === 'grocery' ? 14 : 0,
            is_warranty_enabled: kind === 'durable' || kind === 'gadget',
          }),
        );
      }
      products.push({ uuid: idOf(p), name, basePrice: price, price, cost: costOf(price, kind), kind, category: cat, n: skuN });
    }
  }
  log(`products: ${products.length}`);

  // suppliers with a contact person and a supply contract
  const supByName = await listAll('/suppliers', 'name');
  const suppliers = [];
  for (const [i, [name, cats]] of SUPPLIERS.entries()) {
    let s = supByName[name];
    const domain = `${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`;
    if (!s) {
      s = dataOf(await api('POST', '/suppliers', { name, phone: `+9411${String(2300000 + i * 4111).slice(0, 7)}`, email: `sales@${domain}` }));
      let contact;
      for (const [k, designation] of ['Sales Manager', 'Accounts Executive'].entries()) {
        const first = FIRST[(i * 5 + k * 11) % FIRST.length];
        const c = await attempt('supplier contact', 'POST', `/suppliers/${idOf(s)}/contacts`, {
          contact_code: `CON-${String(i * 2 + k + 1).padStart(4, '0')}`,
          name: `${first} ${LAST[(i * 3 + k * 7) % LAST.length]}`,
          phone: `+9471${String(4000000 + (i * 2 + k) * 5171).slice(0, 7)}`,
          email: `${first.toLowerCase()}@${domain}`,
          designation,
        });
        contact = contact || (c && idOf(dataOf(c)));
      }
      // most contracts were renewed half-way through the year (version 2)
      const contract = (from, to) => ({ start_date: dateOf(opening + from * DAY), end_date: dateOf(opening + to * DAY), contact_person_uuid: contact });
      const renewed = i % 3 !== 0;
      await attempt('supplier contract', 'POST', `/suppliers/${idOf(s)}/contracts`, renewed ? contract(-180, 185) : contract(-30, 700));
      if (renewed) await attempt('contract renewal', 'POST', `/suppliers/${idOf(s)}/contracts/upgrade`, contract(186, 551));
    }
    suppliers.push({ uuid: idOf(s), name, cats });
  }
  const supplierFor = (category) => pick(suppliers.filter((s) => s.cats.includes(category)));

  // customers who were already known when the history starts; more join during the year
  const existing = await db.sql('SELECT uuid, branch_id FROM customers WHERE deleted_at IS NULL');
  const customersByBranch = branchIds.map((b) => existing.filter((c) => c[1] === b).map((c) => c[0]));
  customerNo = existing.length;
  if (!existing.length) {
    for (let i = 0; i < 75; i++) customersByBranch[i % 3].push(await createCustomer(i % 3, branchIds[i % 3]));
    await db.sql(db.spread('customers', opening - 240 * DAY, opening));
  }
  log(`customers: ${customersByBranch.flat().length}`);

  // bank accounts (one main account per branch, cards settle into it) and a cash float
  const banks = await listAll('/finance/banks');
  const bankByBranch = [];
  const BANK_NAMES = ['City Savings Bank', 'National Trade Bank', 'Northern Development Bank'];
  for (const [i, branchId] of branchIds.entries()) {
    let b = banks.find((x) => x.branch_id === branchId);
    if (!b) {
      b = dataOf(
        await api('POST', '/finance/banks', {
          branch_id: branchId,
          account_number: `10020030${4000 + i * 117}`,
          account_holder_name: 'PeekMart Retail (Pvt) Ltd',
          bank_name: BANK_NAMES[i],
          branch_name: ['Colombo Fort', 'Kandy', 'Jaffna'][i],
          branch_code: ['001', '014', '027'][i],
          account_type: 'current',
          opening_balance: OPENING_BALANCE[i],
          is_cheque_enabled: true,
          is_card_enabled: true,
        }),
      );
      await api('POST', '/finance/transactions/cash', { branch_id: branchId, transaction_type: 'in', amount: OPENING_CASH[i], connected_party_type: 'other', reason: 'Opening cash float' });
    }
    bankByBranch.push(idOf(b));
  }

  // installment (hire-purchase) plans for big-ticket items
  const planned = new Set((await db.sql('SELECT product_uuid FROM installment_plans')).map((r) => r[0]));
  for (const p of products.filter((x) => x.kind === 'durable' && !planned.has(x.uuid))) {
    await attempt('installment plan', 'POST', '/installments/plans', { product_uuid: p.uuid, base_selling_price: p.price, ...hpTerms(p) });
  }
  await db.backdate(opening + 8 * HOUR, opening + 10 * HOUR);
  return { products, supplierFor, customersByBranch, bankByBranch };
}

const hpTerms = (p) => ({
  down_payment: round2(p.price * 0.2),
  period_months: p.price > 100000 ? 12 : 6,
  interest_rate: p.price > 100000 ? 12 : 8,
});

// ─── PHASE 3: trading history ───────────────────────────────────────────────
const BRANCH_WEIGHT = [1.0, 0.72, 0.55];
const BASE_SALES = 10; // tickets per day for a branch of weight 1 on an average weekday

async function refreshStock(branchId, day) {
  // expired batches are not sold; earliest expiry goes first
  const rows = await db.sql(`
    SELECT product_uuid, uuid, available_quantity, selling_price, purchase_price FROM current_stocks
     WHERE branch_id = '${branchId}' AND available_quantity > 0 AND (expiry_date IS NULL OR expiry_date > '${day}')
     ORDER BY expiry_date NULLS LAST, created_at`);
  const map = new Map();
  for (const [product, uuid, qty, price, cost] of rows) {
    if (!map.has(product)) map.set(product, []);
    map.get(product).push({ uuid, qty: +qty, price: +price, cost: +cost });
  }
  return map;
}
const qtyOf = (stock, productUuid) => (stock.get(productUuid) || []).reduce((s, b) => s + b.qty, 0);

/** Target on-hand quantity per product, sized to a few weeks of sales. */
function targetQty(p, weight) {
  const base = { staple: 95, grocery: 75, household: 50, gadget: 12, durable: 4 }[p.kind];
  return Math.max(2, Math.round(base * weight));
}

/**
 * Expiry dates are rounded to the 15th or the month end, like real stock, so deliveries
 * share batches. Dairy and bakery are short-dated: some of it nears expiry or is thrown out.
 */
function expiryFor(p, dayStart) {
  if (p.kind !== 'grocery' && p.kind !== 'staple') return {};
  const shelfLife = p.category === 'Dairy & Bakery' ? int(18, 34) : p.kind === 'staple' ? 240 : int(75, 150);
  const d = new Date(dayStart + TZ + shelfLife * DAY);
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()];
  const date = d.getUTCDate() <= 15 ? new Date(Date.UTC(y, m, 15)) : new Date(Date.UTC(y, m + 1, 0));
  return { expiry_date: date.toISOString().slice(0, 10) };
}

let chequeNo = 0;
const nextCheque = (bi) => `${['CSB', 'NTB', 'NDB'][bi]}-${String(100200 + chequeNo++)}`;

async function placeOrder(master, supplierUuid, items, dayStart, status = 'ordered') {
  const r = await attempt('purchase', 'POST', '/purchases', { supplier_uuid: supplierUuid, purchased_at: isoAt(dayStart, 8, int(0, 25)), status, items });
  return r && idOf(dataOf(r));
}

async function restock(bi, branchId, master, stock, dayStart, opening) {
  const w = BRANCH_WEIGHT[bi];
  const bySupplier = new Map();
  for (const p of master.products) {
    const have = qtyOf(stock, p.uuid);
    const target = targetQty(p, w) * (opening ? 1.3 : 1);
    if (have > target * 0.35) continue;
    const s = master.supplierFor(p.category);
    if (!bySupplier.has(s.uuid)) bySupplier.set(s.uuid, []);
    bySupplier.get(s.uuid).push({
      stock_uuid: p.uuid, // purchases take the product uuid here
      quantity: Math.max(1, Math.round(target - have)),
      purchase_price: p.cost,
      selling_price: p.price,
      min_price: round2(p.price * 0.92),
      ...expiryFor(p, dayStart),
    });
  }
  if (!bySupplier.size) return 0;

  await as(managerOf(bi), branchId);
  let [[cash, bank]] = await db.sql(`
    SELECT (SELECT COALESCE(SUM(CASE WHEN transaction_type = 'in' THEN amount ELSE -amount END), 0) FROM cash_transactions WHERE deleted_at IS NULL AND branch_id = '${branchId}'),
           (SELECT current_balance FROM banks WHERE uuid = '${master.bankByBranch[bi]}')`);
  cash = +cash;
  bank = +bank;
  let created = 0;
  for (const [supplierUuid, items] of bySupplier) {
    const id = await placeOrder(master, supplierUuid, items, dayStart);
    if (!id) continue;
    const total = round2(items.reduce((s, it) => s + it.quantity * it.purchase_price, 0));
    const credit = { payment_type: 'credit', due_date: dateOf(dayStart + pick([21, 30, 45]) * DAY) };
    const r = rand();
    let payment = credit;
    if (r > 0.35 && cash - total > 200000) payment = { payment_type: 'cash' };
    else if (r > 0.35 && bank - total > 800000) {
      payment = chance(0.3)
        ? { payment_type: 'cheque', bank_uuid: master.bankByBranch[bi], cheque_no: nextCheque(bi), issued_date: dateOf(dayStart), due_date: dateOf(dayStart + int(7, 21) * DAY) }
        : { payment_type: 'bank', bank_uuid: master.bankByBranch[bi] };
    }
    if (payment.payment_type === 'cash') cash -= total;
    if (payment.payment_type === 'bank') bank -= total;
    await attempt('complete purchase', 'PUT', `/purchases/${id}/complete`, { ...payment, amount: total });
    created++;
  }
  return created;
}

function basket(master, stock) {
  const lines = [];
  const of = (...kinds) => master.products.filter((x) => kinds.includes(x.kind));
  const r = rand();
  if (r < 0.06) {
    // durable-goods sale (TV, fridge, phone…); cheaper items sell more often
    const a = pick(of('durable'));
    const b = pick(of('durable'));
    lines.push({ p: a.price < b.price ? a : b, qty: 1 });
    if (chance(0.4)) lines.push({ p: pick(of('gadget')), qty: 1 });
  } else if (r < 0.18) {
    lines.push({ p: pick(of('gadget')), qty: 1 });
    if (chance(0.5)) lines.push({ p: pick(of('household')), qty: int(1, 2) });
  } else {
    const pool = of('staple', 'grocery', 'household');
    const n = int(2, 8);
    for (let i = 0; i < n; i++) {
      // some products are clear best sellers
      const p = pool[Math.floor(pool.length * rand() ** 1.5)];
      if (!lines.some((l) => l.p === p)) lines.push({ p, qty: p.kind === 'staple' ? int(1, 2) : int(1, 4) });
    }
    // things people buy together
    const also = (a, b) => {
      if (lines.some((l) => l.p.name.startsWith(a)) && chance(0.45)) {
        const p = master.products.find((x) => x.name.startsWith(b));
        if (!lines.some((l) => l.p === p)) lines.push({ p, qty: 1 });
      }
    };
    also('Ceylon Black Tea', 'Sugar');
    also('Sandwich Bread', 'Butter');
    also('Samba Rice', 'Red Lentils');
  }
  const items = [];
  for (const { p, qty } of lines) {
    const batch = (stock.get(p.uuid) || []).find((b) => b.qty >= qty);
    if (!batch) continue;
    batch.qty -= qty;
    items.push({ p, batch, qty });
  }
  return items;
}

async function sell(bi, master, stock, soldAt, dayStart, redeemable, stats) {
  const lines = basket(master, stock);
  if (!lines.length) return null;
  const durable = lines.find((l) => l.p.kind === 'durable');
  let customer = durable || chance(0.5) ? pick(master.customersByBranch[bi]) : null;
  const useInstallment = durable && chance(0.45);

  const items = lines.map(({ p, batch, qty }) => ({
    stock_uuid: batch.uuid,
    product_uuid: p.uuid,
    quantity: qty,
    selling_price: batch.price,
    discount_per_unit: p.kind === 'household' && chance(0.18) ? round2(batch.price * 0.05) : p.kind === 'gadget' && chance(0.12) ? round2(batch.price * 0.08) : 0,
    ...(useInstallment && p === durable.p
      ? { use_installment: true, installment: { full_selling_price: batch.price, ...hpTerms(p) } }
      : {}),
  }));
  const nonStock = [];
  if (durable && chance(0.5)) nonStock.push({ name: 'Home delivery & setup', unit: 'service', quantity: 1, cost_per_unit: 900, selling_price: 1500 });
  else if (lines.some((l) => l.p.kind === 'gadget') && chance(0.15)) nonStock.push({ name: 'Gift wrapping', unit: 'service', quantity: 1, cost_per_unit: 60, selling_price: 200 });

  const bank = { bank_uuid: master.bankByBranch[bi] };
  const total = items.reduce((s, i) => s + i.quantity * i.selling_price, 0);
  const r = rand();
  let payment = { payment_method: 'cash' };
  if (useInstallment) payment = { payment_method: 'bank', ...bank };
  else if (customer && r < 0.07) payment = { payment_method: 'credit', due_date: dateOf(dayStart + pick([14, 30, 45]) * DAY) };
  else if (customer && total > 20000 && r < 0.25) {
    payment = { payment_method: 'cheque', ...bank, cheque_no: `CHQ-${String(700100 + chequeNo++)}`, issued_date: dateOf(dayStart), cheque_due_date: dateOf(dayStart + int(3, 21) * DAY) };
  } else if (durable || r < 0.42) payment = { payment_method: 'bank', ...bank };

  // loyalty: 1 point = Rs 1 off, applied to the first line like the POS does
  let redeemed = 0;
  if (!useInstallment && redeemable.length && chance(0.12)) {
    const [uuid, balance] = redeemable.pop();
    redeemed = Math.min(Math.floor(balance / 2), Math.floor(items[0].selling_price * items[0].quantity * 0.4));
    if (redeemed > 0) {
      customer = uuid;
      items[0].discount_per_unit = round2(redeemed / items[0].quantity);
    }
  }

  const res = await attempt('sale', 'POST', '/sales', {
    ...payment,
    ...(customer ? { customer_uuid: customer } : {}),
    ...(redeemed > 0 ? { redeemed_points: redeemed } : {}),
    sold_at: soldAt,
    items,
    non_stock_items: nonStock,
  });
  if (!res) {
    stats.failed++;
    for (const l of lines) l.batch.qty += l.qty;
    return null;
  }
  stats.sales++;
  if (useInstallment) stats.installment++;
  return { uuid: idOf(dataOf(res)), customer, payment: payment.payment_method, useInstallment, lines };
}

const RETURN_REASONS = [
  ['Customer changed their mind', 'good'],
  ['Wrong size purchased', 'good'],
  ['Packaging damaged', 'damaged'],
  ['Item not working', 'defective'],
];
async function takeReturn(bi, branchId, master, recent, stats) {
  const candidates = recent.filter((s) => !s.useInstallment && s.payment !== 'credit' && s.payment !== 'cheque' && s.lines.length);
  if (!candidates.length) return;
  const sale = pick(candidates);
  recent.splice(recent.indexOf(sale), 1);
  const line = pick(sale.lines);
  const [return_reason, condition_status] = pick(line.p.kind === 'durable' || line.p.kind === 'gadget' ? RETURN_REASONS : RETURN_REASONS.slice(0, 3));
  const refund = sale.customer && chance(0.2) ? { refund_method: 'credit_note' } : sale.payment === 'bank' ? { refund_method: 'bank', bank_uuid: master.bankByBranch[bi] } : { refund_method: 'cash' };
  await as(managerOf(bi), branchId);
  const full = chance(0.35);
  const items = (full ? sale.lines : [line]).map((l) => ({ stock_uuid: l.batch.uuid, quantity: full ? l.qty : 1, return_reason, condition_status }));
  if (await attempt('sales return', 'POST', `/sales/${sale.uuid}/return`, { ...refund, notes: return_reason, items })) stats.returns++;
}

/** Customers and suppliers settle what is due; installments and cheques are processed. */
async function settleDue(day, branchIds, master, stats) {
  // store credit notes are valid for a year, but customers use them within a couple of weeks
  const dueOn = "CASE WHEN c.credit_type = 'payable' AND c.connected_party_type = 'customer' THEN c.start_date + 12 ELSE c.due_date END";
  const cols = "c.uuid, c.branch_id, c.credit_type, c.connected_party_type, c.amount - COALESCE((SELECT SUM(amount) FROM credit_payments p WHERE p.credit_uuid = c.uuid), 0), '" + day + "'::date - (" + dueOn + ')';
  const credits = await db.sql(`SELECT ${cols} FROM credits c WHERE c.status <> 'settled' AND c.deleted_at IS NULL AND ${dueOn} <= '${day}'::date + 12`);
  for (const [uuid, branchId, type, , left, late] of credits) {
    const h = habit(uuid);
    const bi = branchIds.indexOf(branchId);
    // payables are paid on time; most customers pay around the due date, 6% never do
    const payOn = type === 'payable' ? -(h % 4) : h < 6 ? Infinity : h < 70 ? (h % 14) - 9 : (h % 25) + 1;
    if (+late < payOn || !(+left > 0)) {
      // some slow payers send a part payment when it falls due
      if (!(type === 'receivable' && h >= 85 && +late === 0)) continue;
    }
    const partial = +late < payOn;
    const viaBank = type === 'payable' ? true : h % 2 === 0;
    const amount = partial ? round2(+left * 0.4) : +left;
    await as(managerOf(bi), branchId);
    const pay = (bank) => ({ amount, ledger_type: bank ? 'bank' : 'cash', ...(bank ? { bank_uuid: master.bankByBranch[bi] } : {}), remarks: partial ? 'Part payment' : 'Settled in full' });
    const r = await attempt('credit payment', 'POST', `/finance/credits/${uuid}/payments`, pay(viaBank));
    if (r) stats.creditPayments++;
  }

  const due = await db.sql(`
    SELECT ip.uuid, ic.uuid, ic.branch_id, ip.payment_number, '${day}'::date - ip.due_date
      FROM installment_payments ip JOIN installment_contracts ic ON ic.uuid = ip.contract_uuid
     WHERE ip.status = 'pending' AND ic.status = 'active' AND ip.due_date <= '${day}'::date
     ORDER BY ic.uuid, ip.payment_number`);
  const defaulted = new Set();
  for (const [uuid, contract, branchId, number, late] of due) {
    const h = habit(contract);
    const bi = branchIds.indexOf(branchId);
    if (h < 7 && +number > 2) {
      // stopped paying; written off after four months
      if (+late > 120 && !defaulted.has(contract)) {
        defaulted.add(contract);
        await as(managerOf(bi), branchId);
        await attempt('contract default', 'PATCH', `/installments/contracts/${contract}/status`, { status: 'defaulted' });
      }
      continue;
    }
    if (+late < (h < 25 ? h : h % 4)) continue;
    await as(managerOf(bi), branchId);
    const r = await attempt('installment', 'POST', `/installments/contracts/${contract}/payments/${uuid}/record`, h % 3 ? { payment_method: 'cash' } : { payment_method: 'bank', bank_uuid: master.bankByBranch[bi] });
    if (r) stats.installmentPayments++;
  }

  const cheques = await db.sql(`SELECT uuid, branch_id, transaction_type FROM cheques WHERE status = 'issued' AND deleted_at IS NULL AND COALESCE(due_date, issued_date) < '${day}'`);
  for (const [uuid, branchId, direction] of cheques) {
    await as(managerOf(branchIds.indexOf(branchId)), branchId);
    const status = direction === 'in' && habit(uuid) < 6 ? 'bounced' : 'cleared';
    if (await attempt('cheque', 'PUT', `/finance/cheques/${uuid}/status`, { status })) stats.cheques++;
  }
}

async function payExpenses(dayStart, branchIds, master) {
  const date = dateOf(dayStart);
  const month = new Date(`${date}T00:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  for (const [bi, branchId] of branchIds.entries()) {
    for (const [dom, reason, amounts, ledger] of EXPENSES) {
      if (+date.slice(8) !== dom) continue;
      await as(managerOf(bi), branchId);
      const amount = reason === 'Electricity bill' || reason === 'Transport & delivery' ? Math.round((amounts[bi] * (0.88 + rand() * 0.24)) / 100) * 100 : amounts[bi];
      if (ledger === 'bank') {
        await attempt('expense', 'POST', '/finance/transactions/bank', { bank_uuid: master.bankByBranch[bi], transaction_type: 'debit', amount, reference_type: 'expense', reason: `${reason} - ${month}` });
      } else {
        await attempt('expense', 'POST', '/finance/transactions/cash', { branch_id: branchId, transaction_type: 'out', amount, connected_party_type: 'other', reason: `${reason} - ${month}` });
      }
    }
    if (chance(0.07)) {
      await as(managerOf(bi), branchId);
      await attempt('petty cash', 'POST', '/finance/transactions/cash', { branch_id: branchId, transaction_type: 'out', amount: int(8, 60) * 100, connected_party_type: 'other', reason: `Petty cash - ${pick(['cleaning supplies', 'stationery', 'minor repairs', 'staff refreshments'])}` });
    }
  }
}

async function adjust(bi, branchIds, payload, stats, decision = 'approve') {
  await as(managerOf(bi), branchIds[bi]);
  const r = await attempt('stock adjustment', 'POST', '/inventory/adjustments', { branch_id: branchIds[bi], ...payload });
  if (!r || !decision) return;
  await as(OWNER_LOGIN.email, branchIds[bi]);
  if (await attempt(`adjustment ${decision}`, 'PUT', `/inventory/adjustments/${idOf(dataOf(r))}/${decision}`, {})) stats.adjustments++;
}
const out = (p, batch, quantity) => ({ product_uuid: p.uuid, stock_uuid: batch.uuid, quantity, adjustment_type: 'decrease', purchase_price: batch.cost });

/** Write-offs, stock counts, transfers between branches and disposal of expired goods. */
async function stockCare(d, dayStart, branchIds, master, stocks, stats) {
  const changed = new Set();
  const someBatch = (bi, kinds, min) => {
    const options = master.products.filter((p) => kinds.includes(p.kind)).flatMap((p) => (stocks[bi].get(p.uuid) || []).filter((b) => b.qty >= min).map((b) => [p, b]));
    return options.length ? pick(options) : null;
  };
  for (const bi of branchIds.keys()) {
    if (d % 7 === bi) {
      const expired = await db.sql(`SELECT product_uuid, uuid, available_quantity, purchase_price FROM current_stocks WHERE branch_id = '${branchIds[bi]}' AND available_quantity > 0 AND expiry_date <= '${dateOf(dayStart)}'`);
      if (expired.length) {
        await adjust(bi, branchIds, { adjustment_type: 'expired_disposal', reason: 'Expired stock removed from shelves', items: expired.map(([product_uuid, stock_uuid, qty, cost]) => ({ product_uuid, stock_uuid, quantity: +qty, adjustment_type: 'decrease', purchase_price: +cost })) }, stats);
      }
    }
    if (d % 26 === 5 + bi * 7) {
      const hit = someBatch(bi, ['grocery', 'household', 'staple'], 6);
      if (hit) await adjust(bi, branchIds, { adjustment_type: 'damage_write_off', reason: pick(['Damaged in storage', 'Broken during unloading', 'Water damage in store room']), items: [out(...hit, int(1, 4))] }, stats);
      changed.add(bi);
    }
    if (d % 45 === 12 + bi * 11) {
      const hit = someBatch(bi, ['grocery', 'household'], 6);
      if (hit) await adjust(bi, branchIds, { adjustment_type: 'audit_correction', reason: 'Monthly stock count correction', items: [out(...hit, int(1, 3))] }, stats);
      changed.add(bi);
    }
  }
  if (d % 24 === 15) {
    const to = 1 + (Math.floor(d / 24) % 2);
    const hit = someBatch(0, ['household', 'grocery'], 20);
    if (hit) await adjust(0, branchIds, { adjustment_type: 'branch_transfer', destination_branch_id: branchIds[to], reason: `Stock balancing: Colombo to ${['', 'Kandy', 'Jaffna'][to]}`, items: [out(...hit, int(6, 12))] }, stats);
    changed.add(0).add(to);
  }
  for (const bi of changed) stocks[bi] = await refreshStock(branchIds[bi], dateOf(dayStart));
}

/** Faulty goods sent back to the supplier. */
async function supplierReturn(bi, branchIds, dayStart, stats, decision) {
  const rows = await db.sql(`
    SELECT p.uuid, p.supplier_uuid, i.stock_uuid, i.purchase_price
      FROM purchases p JOIN purchase_items i ON i.purchase_uuid = p.uuid
      JOIN current_stocks c ON c.product_uuid = i.stock_uuid AND c.branch_id = p.branch_id
                           AND c.purchase_price = i.purchase_price AND c.expiry_date IS NULL AND c.available_quantity >= 2
     WHERE p.branch_id = '${branchIds[bi]}' AND p.status = 'received' AND i.expiry_date IS NULL AND i.quantity >= 2
     ORDER BY p.purchased_at DESC LIMIT 20`);
  if (!rows.length) return;
  const [purchase_uuid, supplier_uuid, product_id, cost] = pick(rows);
  await as(managerOf(bi), branchIds[bi]);
  const r = await attempt('purchase return', 'POST', '/purchases/returns', {
    purchase_return_id: `PRT-${dateOf(dayStart).replace(/-/g, '')}-${bi + 1}${int(10, 99)}`,
    purchase_uuid,
    supplier_uuid,
    return_date: isoAt(dayStart, 11, 0),
    reason: pick(['Defective units from the factory', 'Wrong model delivered', 'Damaged on arrival']),
    items: [{ product_id, quantity: 1, unit_cost: +cost, condition_status: pick(['defective', 'damaged']) }],
  });
  if (r && decision && (await attempt(`purchase return ${decision}`, 'PUT', `/purchases/returns/${idOf(dataOf(r))}/${decision}`, {}))) stats.purchaseReturns++;
}

async function phaseHistory(setup, master, days) {
  const { branchIds } = setup;
  const now = Date.now() - 60000;
  const fresh = (await db.sql("SELECT count(*) FROM sales WHERE status NOT IN ('draft', 'cancelled')"))[0][0] === '0';
  const start = await historyStart(days);
  const total = Math.floor((now - start) / DAY);
  chequeNo = +(await db.sql('SELECT count(*) FROM cheques'))[0][0];
  const stats = { sales: 0, purchases: 0, installment: 0, returns: 0, creditPayments: 0, installmentPayments: 0, cheques: 0, adjustments: 0, purchaseReturns: 0, newCustomers: 0, failed: 0 };
  if (start + 9 * HOUR > now) {
    log('history is already up to date');
    return stats;
  }
  log(`history: ${dateOf(start)} to ${dateOf(now)}`);

  const stocks = [];
  if (fresh) {
    for (const [bi, branchId] of branchIds.entries()) {
      stats.purchases += await restock(bi, branchId, master, new Map(), start - DAY, true);
    }
    await db.backdate(start - DAY + 10 * HOUR, start - DAY + 18 * HOUR);
    log(`opening stock received (${stats.purchases} purchase orders)`);
  }
  for (const [bi, branchId] of branchIds.entries()) stocks[bi] = await refreshStock(branchId, dateOf(start));

  const recent = branchIds.map(() => []);
  const [[firstSale]] = await db.sql('SELECT COALESCE(min(sold_at)::date::text, \'\') FROM sales');
  const epoch = firstSale ? startOfDay(firstSale) : start;

  for (let i = 0; i <= total; i++) {
    const dayStart = start + i * DAY;
    const open = dayStart + 8 * HOUR;
    const close = Math.min(dayStart + 20.5 * HOUR, now);
    if (close < open + HOUR) break; // the shop has not opened yet today
    const d = Math.round((dayStart - epoch) / DAY); // day number since the business started
    const date = dateOf(dayStart);
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    const dom = +date.slice(8);
    const month = +date.slice(5, 7);
    const weekday = dow === 0 || dow === 6 ? 1.35 : dow === 5 ? 1.15 : 1;
    const growth = 0.8 + 0.4 * Math.min(d / 365, 1.2); // the business grows over the year
    const payday = dom >= 25 ? 1.12 : 1;
    const season = month === 12 || (month === 4 && dom < 15) ? 1.3 : month === 5 ? 0.92 : 1; // Christmas, Avurudu

    // supplier price rise on a quarter of the groceries half-way through the year
    for (const p of master.products) {
      if ((p.kind === 'staple' || p.kind === 'grocery') && p.n % 4 === 0 && d > 180) {
        p.price = Math.round((p.basePrice * 1.06) / 5) * 5;
        p.cost = costOf(p.price, p.kind);
      }
    }

    await settleDue(date, branchIds, master, stats);
    await payExpenses(dayStart, branchIds, master);
    await stockCare(d, dayStart, branchIds, master, stocks, stats);
    if (d % 33 === 20) await supplierReturn(Math.floor(d / 33) % 3, branchIds, dayStart, stats, d % 5 === 3 ? 'reject' : 'approve');

    const redeemable = await db.sql('SELECT l.customer_uuid, l.points_balance, c.branch_id FROM loyalty_points l JOIN customers c ON c.uuid = l.customer_uuid WHERE l.points_balance >= 60 ORDER BY md5(l.customer_uuid::text || \'' + date + "') LIMIT 12");

    for (const [bi, branchId] of branchIds.entries()) {
      if (d > 0 && d % 6 === bi * 2) stats.purchases += await restock(bi, branchId, master, stocks[bi], dayStart, false);
      stocks[bi] = await refreshStock(branchId, date);

      await as(cashierOf(bi), branchId);
      if (chance(0.16 * BRANCH_WEIGHT[bi])) {
        const c = await createCustomer(bi, branchId);
        if (c) {
          master.customersByBranch[bi].push(c);
          stats.newCustomers++;
        }
      }

      const open_ = (close - open) / (12.5 * HOUR);
      const nSales = Math.max(1, Math.round(BASE_SALES * BRANCH_WEIGHT[bi] * weekday * growth * payday * season * (0.75 + rand() * 0.5) * open_));
      // lunch-time and after-work peaks
      const times = Array.from({ length: nSales }, () => {
        const r = rand();
        const h = r < 0.3 ? 11 + rand() * 2.5 : r < 0.75 ? 16.5 + rand() * 3.5 : 8 + rand() * 12.5;
        return dayStart + h * HOUR;
      }).map((t) => (t < close ? t : open + rand() * (close - open))).sort((a, b) => a - b);
      const own = redeemable.filter((r) => r[2] === branchId);
      for (const t of times) {
        const sale = await sell(bi, master, stocks[bi], new Date(t).toISOString(), dayStart, own, stats);
        if (sale) recent[bi].push(sale);
      }
      if (chance(0.16 * BRANCH_WEIGHT[bi] + 0.04)) await takeReturn(bi, branchId, master, recent[bi], stats);
      recent[bi] = recent[bi].slice(-40);
    }
    await db.backdate(open, close);
    if (i % 30 === 0 || i === total) log(`${date}: ${stats.sales} sales, ${stats.purchases} purchase orders`);
  }

  await openItems(branchIds, master, stats, now);
  await rebuildAnalytics(branchIds, start, total);
  log(`history done: ${JSON.stringify(stats)}`);
  if (problems.size) log(`API problems:\n  ${[...problems].map(([k, n]) => `${n}x ${k}`).join('\n  ')}`);
  return stats;
}

/** Work in progress, so every screen has something to act on during a demo. */
async function openItems(branchIds, master, stats, now) {
  const dayStart = startOfDay(dateOf(now));
  const [[pending]] = await db.sql("SELECT (SELECT count(*) FROM sales WHERE status = 'draft') + (SELECT count(*) FROM purchases WHERE status IN ('draft', 'ordered'))");
  if (+pending === 0) {
    const items = (cat, n) => master.products.filter((p) => p.category === cat).slice(0, n).map((p) => ({ stock_uuid: p.uuid, quantity: p.kind === 'durable' ? 2 : 40, purchase_price: p.cost, selling_price: p.price, min_price: round2(p.price * 0.92), ...expiryFor(p, dayStart) }));
    for (const [bi, cat, status, cancel] of [[0, 'Beverages', 'ordered'], [1, 'Electronics', 'ordered'], [2, 'Rice & Grains', 'ordered'], [0, 'Household', 'draft'], [1, 'Personal Care', 'ordered', true], [2, 'Dairy & Bakery', 'ordered', true]]) {
      await as(managerOf(bi), branchIds[bi]);
      const id = await placeOrder(master, master.supplierFor(cat).uuid, items(cat, 4), dayStart - DAY, status);
      if (id && cancel) await attempt('cancel purchase', 'PUT', `/purchases/${id}/cancel`, {});
    }
    for (const [bi, n] of [[0, 3], [1, 2], [2, 1]]) {
      await as(cashierOf(bi), branchIds[bi]);
      for (let k = 0; k < n; k++) {
        const lines = basket(master, await refreshStock(branchIds[bi], dateOf(now)));
        const r = await attempt('draft sale', 'POST', '/sales/draft', {
          customer_uuid: pick(master.customersByBranch[bi]),
          sold_at: new Date(now - int(5, 90) * 60000).toISOString(),
          items: lines.map(({ p, batch, qty }) => ({ stock_uuid: batch.uuid, product_uuid: p.uuid, quantity: qty, selling_price: batch.price })),
        });
        if (r && k === 2) await attempt('cancel draft', 'PUT', `/sales/${idOf(dataOf(r))}/cancel`, {});
      }
    }
    for (const bi of [0, 1]) await supplierReturn(bi, branchIds, dayStart, stats, null);
    for (const [bi, adjustment_type, reason, decision] of [[0, 'damage_write_off', 'Bottles broken on the shelf', null], [1, 'audit_correction', 'Count difference found this week', null], [2, 'damage_write_off', 'Torn packaging', 'reject']]) {
      const stock = await refreshStock(branchIds[bi], dateOf(now));
      const p = pick(master.products.filter((x) => x.kind === 'household' && (stock.get(x.uuid) || []).some((b) => b.qty > 4)));
      await adjust(bi, branchIds, { adjustment_type, reason, items: [out(p, stock.get(p.uuid).find((b) => b.qty > 4), 2)] }, stats, decision);
    }
    // post-dated cheques that have not reached the bank yet
    for (const [bi, amount, dueIn, transaction_type, reason] of [[0, 148500, 9, 'in', 'Customer payment - post-dated cheque'], [1, 86250, 14, 'in', 'Customer payment - post-dated cheque'], [2, 64900, 6, 'in', 'Customer payment - post-dated cheque'], [0, 212000, 12, 'out', 'Purchase payment - post-dated cheque']]) {
      await as(managerOf(bi), branchIds[bi]);
      await attempt('cheque issue', 'POST', '/finance/cheques', {
        cheque_no: `CHQ-8${String(90001 + bi * 10 + dueIn)}`, branch_id: branchIds[bi], bank_uuid: master.bankByBranch[bi], amount, transaction_type, reason,
        issued_date: dateOf(dayStart - DAY), due_date: dateOf(dayStart + dueIn * DAY),
      });
    }
    await db.backdate(now - 20 * HOUR, now);
  }
  // the latest bills of each branch are still waiting at the checkout counter
  await db.sql(`UPDATE sales SET checkout_status = 'pending', checkout_at = NULL, checkout_by = NULL
     WHERE uuid IN (SELECT uuid FROM (SELECT uuid, row_number() OVER (PARTITION BY branch_id ORDER BY sold_at DESC) n FROM sales WHERE status = 'completed') x WHERE n <= 3)`);
}

/** Rebuilds daily analytics from raw data (profit, customers, card/credit split). */
async function rebuildAnalytics(branchIds, start, days) {
  let n = 0;
  for (const branchId of branchIds) {
    await as(OWNER_LOGIN.email, branchId);
    for (let d = -1; d <= days; d++) {
      const day = dateOf(start + d * DAY);
      if (await attempt('analytics', 'POST', '/analytics/recalculate', { analytics_date: day, branch_id: branchId })) n++;
    }
  }
  log(`analytics days rebuilt: ${n}`);
}

module.exports = { phaseMaster, phaseHistory, rebuildAnalytics };
