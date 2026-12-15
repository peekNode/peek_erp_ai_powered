'use strict';
/**
 * Direct database access for the demo seeder (psql inside the postgres container).
 *
 * The API rightly stamps ledger rows with the current time. For a believable history
 * every simulated day's rows are moved to that day. Rows created by this run are the
 * ones with created_at >= the run's start; once moved they no longer match, so a day
 * can never touch earlier days or data entered by hand before the run.
 */
const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const conns = {};
let runStart = null;

function connect(dbName) {
  const child = spawn(
    'docker',
    ['compose', 'exec', '-T', 'postgres', 'sh', '-c', `exec psql -U "$POSTGRES_USER" -d ${dbName} -qAt -F '\x1f' -v ON_ERROR_STOP=1`],
    { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  const c = { child, out: '', err: '', n: 0, waiting: null };
  child.stdout.setEncoding('utf8').on('data', (d) => {
    c.out += d;
    const w = c.waiting;
    if (w && c.out.includes(w.mark)) {
      const body = c.out.slice(0, c.out.indexOf(w.mark));
      c.out = c.out.slice(c.out.indexOf(w.mark) + w.mark.length).replace(/^\n/, '');
      c.waiting = null;
      // one line per row; a row can be an empty string, so only drop the final newline
      w.resolve(body ? body.replace(/\n$/, '').split('\n').map((l) => l.split('\x1f')) : []);
    }
  });
  child.stderr.setEncoding('utf8').on('data', (d) => (c.err += d));
  child.on('close', () => {
    delete conns[dbName];
    if (c.waiting) c.waiting.reject(new Error(`psql: ${c.err.trim() || 'connection closed'}`));
  });
  return c;
}

/** Runs SQL and returns rows as arrays of strings. Calls must be awaited one at a time. */
function sql(text, dbName = 'peek_erp_core_business') {
  const c = (conns[dbName] = conns[dbName] || connect(dbName));
  return new Promise((resolve, reject) => {
    const mark = `__done_${++c.n}__`;
    c.waiting = { mark, resolve, reject };
    c.child.stdin.write(`${text.trim().replace(/;?$/, ';')}\n\\echo ${mark}\n`);
  });
}

const CORE_SYSTEM = 'peek_erp_core_system';
const NOTIFICATION = 'peek_erp_notification';
const ts = (ms) => `'${new Date(ms).toISOString()}'::timestamptz`;

async function begin() {
  [[runStart]] = await sql('SELECT now()');
}
async function end() {
  for (const c of Object.values(conns)) c.child.stdin.end();
}

// Spread this run's untouched rows of one table evenly across [from, to], keeping their order.
const spread = (table, from, to, { col = 'created_at', set = '' } = {}) => `
  UPDATE ${table} t SET ${col} = r.ts${set}
    FROM (SELECT uuid, ${ts(from)} + (${ts(to)} - ${ts(from)})
                 * (row_number() OVER (ORDER BY ${col}, uuid))::float8 / (count(*) OVER () + 1)::float8 AS ts
            FROM ${table} WHERE ${col} >= '${runStart}') r
   WHERE t.uuid = r.uuid`;

const TOUCHED = [
  'sales', 'purchases', 'credits', 'cheques', 'banks', 'bank_transactions', 'cash_transactions',
  'sales_returns', 'sales_return_items', 'purchase_returns', 'purchase_return_items',
  'stock_adjustments', 'current_stocks', 'installment_contracts', 'installment_payments', 'installment_receipts',
  'non_stock_sale_items', 'loyalty_points', 'customers', 'installment_plans', 'products',
  'categories', 'sub_categories', 'brands', 'suppliers', 'supplier_contacts', 'supplier_contracts',
];

/** Moves everything written since the last call onto the simulated period [from, to]. */
async function backdate(from, to) {
  const RS = `'${runStart}'`;
  await sql(`
    BEGIN;
    -- The POS banks only the down payment of a hire-purchase sale (the rest arrives as
    -- installments), while the sale itself is recorded at full price.
    CREATE TEMP TABLE hp ON COMMIT DROP AS
      SELECT bt.uuid, bt.bank_uuid, SUM(ic.selling_price - ic.down_payment) AS financed
        FROM installment_contracts ic
        JOIN bank_transactions bt ON bt.reference_uuid = ic.sale_uuid AND bt.reference_type = 'sale'
       WHERE ic.created_at >= ${RS} AND bt.created_at >= ${RS}
       GROUP BY bt.uuid, bt.bank_uuid;
    UPDATE bank_transactions bt SET amount = bt.amount - hp.financed FROM hp WHERE hp.uuid = bt.uuid;
    UPDATE banks b SET current_balance = b.current_balance - x.f
      FROM (SELECT bank_uuid, SUM(financed) f FROM hp GROUP BY 1) x WHERE x.bank_uuid = b.uuid;

    -- Rows that belong to a sale or purchase take its exact time
    UPDATE cash_transactions x SET created_at = s.sold_at FROM sales s
     WHERE x.created_at >= ${RS} AND s.created_at >= ${RS} AND x.reason = 'Sale ' || s.sales_no;
    UPDATE bank_transactions x SET created_at = s.sold_at FROM sales s
     WHERE x.created_at >= ${RS} AND x.reference_type = 'sale' AND x.reference_uuid = s.uuid;
    UPDATE cheques x SET created_at = s.sold_at FROM sales s
     WHERE x.created_at >= ${RS} AND s.created_at >= ${RS} AND x.reason = 'Sale ' || s.sales_no;
    UPDATE stock_movements x SET created_at = s.sold_at FROM sales s
     WHERE x.created_at >= ${RS} AND x.reference_type = 'sale' AND x.reference_uuid = s.uuid;
    UPDATE loyalty_points_history x SET processed_at = s.sold_at FROM sales s
     WHERE x.processed_at >= ${RS} AND s.created_at >= ${RS} AND x.reason = 'Sale ' || s.sales_no;
    UPDATE stock_movements x SET created_at = p.purchased_at + interval '2 hours' FROM purchases p
     WHERE x.created_at >= ${RS} AND x.reference_type = 'purchase' AND x.reference_uuid = p.uuid;
    UPDATE installment_payments x SET created_at = c.started_at FROM installment_contracts c
     WHERE x.created_at >= ${RS} AND x.contract_uuid = c.uuid;
    UPDATE installment_contracts SET created_at = started_at WHERE created_at >= ${RS};
    UPDATE purchases SET created_at = purchased_at WHERE created_at >= ${RS};
    UPDATE sales SET checkout_at = sold_at + interval '2 minutes', checkout_status = 'checked_out',
                     checkout_by = created_by
     WHERE created_at >= ${RS} AND status NOT IN ('draft', 'cancelled');
    UPDATE sales SET created_at = sold_at WHERE created_at >= ${RS};

    -- Everything else is spread across the day
    ${[
      spread('cash_transactions', from, to),
      spread('bank_transactions', from, to),
      spread('credits', from, to, { set: ', start_date = r.ts::date' }),
      spread('cheques', from, to),
      spread('sales_returns', from, to, { set: ', return_date = r.ts' }),
      spread('sales_return_items', from, to),
      spread('purchase_returns', from, to, { set: ', return_date = r.ts' }),
      spread('purchase_return_items', from, to),
      spread('stock_movements', from, to),
      spread('stock_adjustments', from, to),
      spread('stock_adjustments', from, to, { col: 'approved_at' }),
      spread('installment_payments', from, to, { col: 'paid_at' }),
      spread('credit_payments', from, to, { col: 'paid_at' }),
      spread('loyalty_points_history', from, to, { col: 'processed_at' }),
      ...['current_stocks', 'non_stock_sale_items', 'loyalty_points', 'customers', 'banks', 'installment_plans',
        'products', 'categories', 'sub_categories', 'brands', 'suppliers', 'supplier_contacts', 'supplier_contracts',
      ].map((t) => spread(t, from, to)),
    ].join(';\n')};
    ${TOUCHED.map((t) => `UPDATE ${t} SET updated_at = GREATEST(created_at, ${ts(to)}) WHERE updated_at >= ${RS}`).join(';\n')};
    COMMIT`);
}

module.exports = { sql, begin, end, backdate, spread, ts, CORE_SYSTEM, NOTIFICATION, runStart: () => runStart };
