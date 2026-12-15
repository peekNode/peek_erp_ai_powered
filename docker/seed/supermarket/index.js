#!/usr/bin/env node
'use strict';
/**
 * One year of trading for a busy supermarket (see README.md in this folder).
 *
 *   node docker/seed/supermarket/index.js            load into an empty business database
 *   node docker/seed/supermarket/index.js --reset    DELETE all business data first, then load
 *   node docker/seed/supermarket/index.js --check    only run the consistency checks
 *
 * Env: DAYS (365), SCALE (1 = about 640 bills on an average weekday), SEED (2026)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { api, login, ctx, log } = require('../demo-data');
const db = require('../demo-data-db');
const { setup, DOMAIN, PASSWORD } = require('./setup');
const { generate, TABLES } = require('./generate');

const DAYS = parseInt(process.env.DAYS || '365', 10);
const SCALE = parseFloat(process.env.SCALE || '1');
const SEED = parseInt(process.env.SEED || '2026', 10);
const has = (flag) => process.argv.includes(flag);
const ROOT = path.resolve(__dirname, '../../..');
const MS_DAY = 86400000;

/** Streams every COPY file through one psql session, in one transaction: all or nothing. */
async function load(dir, reset) {
  const child = spawn('docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c', 'exec psql -U "$POSTGRES_USER" -d peek_erp_core_business -q -v ON_ERROR_STOP=1'], { cwd: ROOT, stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  let failed = false;
  child.stderr.on('data', (d) => (err += d));
  child.stdin.on('error', () => (failed = true)); // psql stopped; its message is in err
  const done = new Promise((resolve) => child.on('close', resolve));
  const write = (chunk) => new Promise((resolve) => {
    if (failed || child.exitCode !== null) return resolve();
    if (child.stdin.write(chunk)) return resolve();
    const next = () => {
      child.stdin.off('drain', next);
      child.off('close', next);
      resolve();
    };
    child.stdin.once('drain', next);
    child.once('close', next);
  });
  await write('BEGIN;\n');
  if (reset) await write(`TRUNCATE ${Object.keys(TABLES).join(', ')}, installment_receipts, quotations, quotation_items, daily_analytics, number_counters CASCADE;\n`);
  for (const [table, cols] of Object.entries(TABLES)) {
    await write(`COPY ${table} (${cols.split(' ').join(', ')}) FROM STDIN;\n`);
    for await (const chunk of fs.createReadStream(path.join(dir, `${table}.copy`), { highWaterMark: 1 << 20 })) await write(chunk);
    await write('\\.\n');
  }
  await write('COMMIT;\n');
  child.stdin.end();
  const status = await done;
  if (status !== 0) throw new Error(`load failed, nothing was saved: ${err.slice(0, 1500)}`);
}

/** Daily figures come from the app's own recalculation. */
async function analytics(branchIds, days) {
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const jobs = [];
  for (const branch_id of branchIds) for (let d = days + 1; d >= 0; d--) jobs.push({ analytics_date: new Date(today - d * MS_DAY).toISOString().slice(0, 10), branch_id });
  let failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let j = jobs.pop(); j; j = jobs.pop()) {
      const r = await api('POST', '/analytics/recalculate', j, { allowFail: true });
      if (r.__error && failed++ < 3) log(`analytics ${j.analytics_date}: ${r.status} ${r.message}`);
    }
  }));
  if (failed) throw new Error(`${failed} analytics days could not be calculated`);
  // the recalculation leaves this one out; live purchases add to it as they are received
  await db.sql(`
    UPDATE daily_analytics a SET total_expense_amount = x.amount
      FROM (SELECT branch_id, (purchased_at AT TIME ZONE 'UTC')::date AS day, SUM(gross_amount) AS amount
              FROM purchases WHERE status IN ('received', 'partially_returned', 'returned') GROUP BY 1, 2) x
     WHERE x.branch_id = a.branch_id AND x.day = a.analytics_date`);
}

const CHECKS = {
  'bill totals match their lines': `SELECT count(*) FROM sales s JOIN (SELECT sales_uuid, SUM(g) g, SUM(n) n FROM (
      SELECT sales_uuid, quantity * selling_price g, quantity * (selling_price - discount_per_unit) n FROM sales_items
      UNION ALL SELECT sales_uuid, quantity * selling_price, quantity * (selling_price - discount_per_unit) FROM non_stock_sale_items) l GROUP BY 1) l ON l.sales_uuid = s.uuid
     WHERE abs(s.gross_amount - l.g) > 0.01 OR abs(s.total_amount - l.n) > 0.01`,
  'every bill has lines': 'SELECT count(*) FROM sales s WHERE NOT EXISTS (SELECT 1 FROM sales_items i WHERE i.sales_uuid = s.uuid)',
  'stock on hand matches stock movements': `SELECT count(*) FROM (SELECT branch_id, product_uuid, SUM(available_quantity) q FROM current_stocks GROUP BY 1, 2) c
     FULL JOIN (SELECT branch_id, product_uuid, SUM(CASE WHEN movement_direction = 'in' THEN quantity ELSE -quantity END) q FROM stock_movements GROUP BY 1, 2) m USING (branch_id, product_uuid)
     WHERE COALESCE(c.q, 0) <> COALESCE(m.q, 0)`,
  'no negative stock': 'SELECT count(*) FROM current_stocks WHERE available_quantity < 0',
  'no expired goods sold': 'SELECT count(*) FROM sales_items i JOIN sales s ON s.uuid = i.sales_uuid JOIN current_stocks c ON c.uuid = i.stock_uuid WHERE c.expiry_date <= (s.sold_at AT TIME ZONE \'Asia/Colombo\')::date AND s.status <> \'cancelled\'',
  'bank balances match bank transactions': `SELECT count(*) FROM banks b JOIN (SELECT bank_uuid, SUM(CASE WHEN transaction_type = 'credit' THEN amount ELSE -amount END) t FROM bank_transactions GROUP BY 1) x ON x.bank_uuid = b.uuid WHERE b.current_balance <> x.t`,
  'cash never goes below zero': `SELECT count(*) FROM (SELECT SUM(CASE WHEN transaction_type = 'in' THEN amount ELSE -amount END) OVER (PARTITION BY branch_id ORDER BY created_at, uuid) r FROM cash_transactions) x WHERE r < 0`,
  'bank never goes below zero': `SELECT count(*) FROM (SELECT SUM(CASE WHEN transaction_type = 'credit' THEN amount ELSE -amount END) OVER (PARTITION BY bank_uuid ORDER BY created_at, uuid) r FROM bank_transactions) x WHERE r < 0`,
  'cash bills have one cash entry each': `SELECT abs((SELECT count(*) FROM sales WHERE payment_method = 'cash' AND payment_method IS NOT NULL) - (SELECT count(*) FROM cash_transactions WHERE reason LIKE 'Sale %'))`,
  'card bills have one bank entry each': `SELECT count(*) FROM sales s WHERE s.payment_method = 'bank' AND NOT EXISTS (SELECT 1 FROM bank_transactions b WHERE b.reference_uuid = s.uuid)`,
  'credit payments match credit status': `SELECT count(*) FROM credits c LEFT JOIN (SELECT credit_uuid, SUM(amount) p FROM credit_payments GROUP BY 1) p ON p.credit_uuid = c.uuid
     WHERE c.status <> CASE WHEN COALESCE(p.p, 0) = 0 THEN 'active' WHEN p.p < c.amount THEN 'partially_paid' WHEN p.p = c.amount THEN 'settled' ELSE 'overpaid' END`,
  'loyalty balances match their history': `SELECT count(*) FROM loyalty_points l LEFT JOIN (SELECT loyalty_uuid, SUM(CASE WHEN transaction_type = 'earn' THEN points ELSE -points END) p FROM loyalty_points_history GROUP BY 1) h ON h.loyalty_uuid = l.uuid WHERE l.points_balance <> COALESCE(h.p, 0) OR l.points_balance < 0`,
  'installments paid match contracts': `SELECT count(*) FROM installment_contracts c WHERE paid_installments <> (SELECT count(*) FROM installment_payments p WHERE p.contract_uuid = c.uuid AND p.status = 'paid')`,
  'installment receipts match the instalments': `SELECT count(*) FROM (SELECT contract_uuid, SUM(paid_amount) p, SUM(arrears_interest_paid) i, SUM(arrears_tax_paid) t FROM installment_payments GROUP BY 1) x
     JOIN (SELECT contract_uuid, SUM(amount) a, SUM(principal_amount) p, SUM(interest_amount) i, SUM(tax_amount) t FROM installment_receipts GROUP BY 1) r USING (contract_uuid)
     WHERE r.a <> r.p + r.i + r.t OR r.i <> x.i OR r.t <> x.t OR r.p > x.p`,
  'returned quantity never exceeds the bill': `SELECT count(*) FROM sales_returns r JOIN sales_return_items ri ON ri.sales_return_id = r.uuid JOIN sales_items si ON si.sales_uuid = r.sales_id AND si.stock_uuid = ri.stock_uuid WHERE ri.quantity > si.quantity`,
  'nothing is dated in the future': `SELECT (SELECT count(*) FROM sales WHERE sold_at > now()) + (SELECT count(*) FROM cash_transactions WHERE created_at > now()) + (SELECT count(*) FROM bank_transactions WHERE created_at > now()) + (SELECT count(*) FROM stock_movements WHERE created_at > now()) + (SELECT count(*) FROM sales_returns WHERE created_at > now())`,
  'daily analytics match the bills': `SELECT count(*) FROM daily_analytics a JOIN (SELECT branch_id, (sold_at AT TIME ZONE 'UTC')::date d, SUM(total_amount) t FROM sales WHERE status = 'completed' GROUP BY 1, 2) s ON s.branch_id = a.branch_id AND s.d = a.analytics_date WHERE abs(a.total_sales_amount - s.t) > 0.01`,
};
async function check() {
  let bad = 0;
  for (const [name, q] of Object.entries(CHECKS)) {
    const [[n]] = await db.sql(q);
    if (+n) bad++;
    console.log(`${+n ? 'FAIL' : ' ok '}  ${name}${+n ? ` (${n} rows)` : ''}`);
  }
  return bad;
}

async function main() {
  if (!has('--check')) {
    const [[rows]] = await db.sql('SELECT (SELECT count(*) FROM sales) + (SELECT count(*) FROM products) + (SELECT count(*) FROM customers)');
    if (+rows > 0 && !has('--reset')) throw new Error('the business database already has data. Use --reset to DELETE it and load again.');
    const now = Date.now();
    const started = now;
    const first = new Date(now + 5.5 * 3600000 - DAYS * MS_DAY).toISOString().slice(0, 10);
    const ids = await setup(first);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'supermarket-'));
    try {
      const r = generate(ids, { outDir: dir, now, days: DAYS, scale: SCALE, seed: SEED, log });
      log(`generated ${r.from} to ${r.to}; loading...`);
      await load(dir, has('--reset'));
      log('loaded; building indexes');
      await db.sql(fs.readFileSync(path.join(__dirname, 'indexes.sql'), 'utf8').replace(/^--.*$/gm, ''));
      await db.sql('ANALYZE');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    log('calculating daily analytics');
    await login({ email: `owner@${DOMAIN}`, password: PASSWORD });
    Object.assign(ctx, { businessId: ids.businessId, branchId: null });
    await analytics(ids.branchIds, DAYS);
    log(`finished in ${Math.round((Date.now() - started) / 1000)}s`);
  }
  const bad = await check();
  await db.end();
  if (bad) process.exitCode = 1;
}

main().catch((e) => {
  console.error('SEED FAILED:', e.message);
  process.exit(1);
});
