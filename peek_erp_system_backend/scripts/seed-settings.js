/**
 * seed-settings.js
 *
 * Seeds all settings categories and definitions into the database via the
 * core-system REST API, authenticated as SUPER_ADMIN.
 *
 * Usage (from peek_erp_system_backend/):
 *   node scripts/seed-settings.js
 *
 * The script is idempotent — it skips any category or definition that already
 * exists (409 Conflict responses are silently ignored).
 */

const http = require('http');

const GATEWAY_URL  = 'http://localhost:8000';
const GATEWAY_SECRET = 'peek-erp-gateway-secret-2025';

const SUPER_ADMIN = {
  email:    'k@admin.local',
  password: 'KISHObigan@1234',
};

// ─────────────────────────────────────────────────────────────────────────────
// HTTP helper
// ─────────────────────────────────────────────────────────────────────────────

/** Decode JWT payload without verifying the signature (for seeder use only). */
function jwtPayload(token) {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  } catch { return {}; }
}

function request(method, path, body, token, userUuid) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const url  = new URL(path, GATEWAY_URL);

    const options = {
      hostname: url.hostname,
      port:     url.port || 80,
      path:     url.pathname + url.search,
      method,
      headers: {
        'Content-Type':     'application/json',
        'x-gateway-secret': GATEWAY_SECRET,
        ...(data     ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        ...(token    ? { Authorization: `Bearer ${token}` }          : {}),
        ...(userUuid ? { 'x-user-uuid': userUuid }                   : {}),
      },
    };

    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        try   { resolve({ status: res.statusCode, body: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, body: raw }); }
      });
    });

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Settings catalogue
// ─────────────────────────────────────────────────────────────────────────────

const CATEGORIES = [
  { name: 'General',       description: 'Core business identity, currency, and regional settings' },
  { name: 'Sales',         description: 'Sales workflow, discounts, payment methods, and checkout rules' },
  { name: 'Purchase',      description: 'Purchase order processing and supplier requirements' },
  { name: 'Inventory',     description: 'Stock thresholds, expiry tracking, and batch management' },
  { name: 'Finance',       description: 'Credit terms, cheque clearing, and financial controls' },
  { name: 'Installment',   description: 'Hire-purchase rates, down-payment limits, and contract rules' },
  { name: 'Notification',  description: 'Alert thresholds, scheduler intervals, and channel switches' },
  { name: 'Dashboard',     description: 'User-level analytics and display preferences' },
];

// Per-category definitions.  Category name → array of definition DTOs.
const DEFINITIONS = {
  General: [
    { key: 'currency_code',         label: 'Currency Code',          data_type: 'string',  default_value: 'LKR',            is_business_level: true,  validation_rules: { maxLength: 10 } },
    { key: 'currency_symbol',       label: 'Currency Symbol',        data_type: 'string',  default_value: 'Rs',             is_business_level: true,  validation_rules: { maxLength: 5 } },
    { key: 'date_format',           label: 'Date Format',            data_type: 'select',  default_value: 'DD/MM/YYYY',     is_business_level: true,  validation_rules: { options: ['DD/MM/YYYY','MM/DD/YYYY','YYYY-MM-DD'] } },
    { key: 'timezone',              label: 'Timezone',               data_type: 'string',  default_value: 'Asia/Colombo',   is_business_level: true },
    { key: 'tax_enabled',           label: 'Tax Enabled',            data_type: 'boolean', default_value: 'false',          is_business_level: true },
    { key: 'tax_percentage',        label: 'Tax Percentage (%)',     data_type: 'number',  default_value: '0',              is_business_level: true,  validation_rules: { min: 0, max: 100 } },
  ],

  Sales: [
    { key: 'allow_credit_sales',        label: 'Allow Credit Sales',          data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'allow_cheque_payments',     label: 'Allow Cheque Payments',       data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'allow_installment_sales',   label: 'Allow Installment (HP) Sales',data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'allow_discounts',           label: 'Allow Discounts',             data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'max_discount_percentage',   label: 'Max Staff Discount (% of profit)',data_type: 'number',  default_value: '5',    is_business_level: true,  validation_rules: { min: 0, max: 100 } },
    { key: 'allow_price_override',      label: 'Allow Manual Price Override', data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'default_credit_days',       label: 'Default Credit Due Days',     data_type: 'number',  default_value: '30',    is_business_level: true,  validation_rules: { min: 1, max: 365 } },
    { key: 'receipt_footer_text',       label: 'Receipt Footer Message',      data_type: 'string',  default_value: 'Thank you for shopping with us!', is_business_level: true, validation_rules: { maxLength: 200 } },
    { key: 'require_customer_on_sale',  label: 'Require Customer on Sale',    data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'allow_draft_sales',         label: 'Allow Saving Sales as Draft', data_type: 'boolean', default_value: 'true',  is_business_level: true },
  ],

  Purchase: [
    { key: 'require_supplier_on_purchase', label: 'Require Supplier on Purchase', data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'auto_update_selling_price',    label: 'Auto-Update Selling Price on Receive', data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'default_purchase_terms_days',  label: 'Default Payment Terms (days)', data_type: 'number', default_value: '30', is_business_level: true, validation_rules: { min: 0, max: 365 } },
  ],

  Inventory: [
    { key: 'low_stock_threshold',     label: 'Low-Stock Alert Threshold (units)', data_type: 'number',  default_value: '10',   is_business_level: true, validation_rules: { min: 0 } },
    { key: 'expiry_alert_days',       label: 'Expiry Alert Window (days)',        data_type: 'number',  default_value: '30',   is_business_level: true, validation_rules: { min: 1 } },
    { key: 'allow_negative_stock',    label: 'Allow Negative Stock',              data_type: 'boolean', default_value: 'false',is_business_level: true },
    { key: 'enable_expiry_tracking',  label: 'Enable Expiry Date Tracking',       data_type: 'boolean', default_value: 'true', is_business_level: true },
    { key: 'enable_batch_tracking',   label: 'Enable Batch / Lot Tracking',       data_type: 'boolean', default_value: 'true', is_business_level: true },
  ],

  Finance: [
    { key: 'credit_grace_period_days', label: 'Credit Grace Period (days)', data_type: 'number',  default_value: '0',   is_business_level: true, validation_rules: { min: 0 } },
    { key: 'enable_cheque_clearing',   label: 'Enable Cheque Clearing Tracking', data_type: 'boolean', default_value: 'true', is_business_level: true },
    { key: 'default_payment_terms',    label: 'Default Payment Terms (days)',     data_type: 'number',  default_value: '30',  is_business_level: true, validation_rules: { min: 0 } },
    { key: 'overdraft_alert_threshold',label: 'Cash Overdraft Alert Threshold',   data_type: 'number',  default_value: '0',   is_business_level: true, validation_rules: { min: 0 } },
  ],

  Installment: [
    { key: 'default_interest_rate',       label: 'Default Interest Rate (%)',      data_type: 'number',  default_value: '0',   is_business_level: true, validation_rules: { min: 0, max: 100 } },
    { key: 'min_down_payment_percentage', label: 'Minimum Down Payment (%)',        data_type: 'number',  default_value: '20',  is_business_level: true, validation_rules: { min: 0, max: 100 } },
    { key: 'max_installment_months',      label: 'Maximum Installment Period (mo)', data_type: 'number',  default_value: '24',  is_business_level: true, validation_rules: { min: 1, max: 120 } },
    { key: 'allow_early_settlement',      label: 'Allow Early Settlement',          data_type: 'boolean', default_value: 'true',is_business_level: true },
    { key: 'early_settlement_discount',   label: 'Early Settlement Discount (%)',   data_type: 'number',  default_value: '0',   is_business_level: true, validation_rules: { min: 0, max: 100 } },
  ],

  Notification: [
    { key: 'high_value_sale_threshold',       label: 'High-Value Sale Alert Threshold', data_type: 'number',  default_value: '50000', is_business_level: true, validation_rules: { min: 0 } },
    { key: 'stock_alert_enabled',             label: 'Stock Level Alerts Enabled',       data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'credit_overdue_alert_enabled',    label: 'Credit Overdue Alerts Enabled',    data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'installment_due_alert_enabled',   label: 'Installment Due Alerts Enabled',   data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'expiry_alert_enabled',            label: 'Product Expiry Alerts Enabled',    data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'scheduler_interval_hours',        label: 'Scheduler Check Interval (hours)', data_type: 'number',  default_value: '1',     is_business_level: true, is_system: true, validation_rules: { min: 1, max: 24 } },
    { key: 'sale_sms_enabled',              label: 'SMS Receipt to Customers',         data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'sale_sms_text',                 label: 'SMS Receipt Text ({name}, {bill}, {amount})', data_type: 'string', default_value: 'Dear {name}, thank you for your purchase. Bill {bill}, Total LKR {amount}. We look forward to serving you again.', is_business_level: true, validation_rules: { maxLength: 300 } },
  ],

  Dashboard: [
    { key: 'default_date_range_days',         label: 'Default Date Range (days)',       data_type: 'number',  default_value: '30',   is_user_level: true, validation_rules: { min: 1, max: 365 } },
    { key: 'analytics_comparison_enabled',    label: 'Show Comparison Period',          data_type: 'boolean', default_value: 'true', is_user_level: true },
    { key: 'show_revenue_chart',              label: 'Show Revenue Overview Chart',     data_type: 'boolean', default_value: 'true', is_user_level: true },
    { key: 'analytics_page_size',             label: 'Analytics Page Size',             data_type: 'number',  default_value: '30',   is_user_level: true, validation_rules: { min: 10, max: 100 } },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function log(msg)  { console.log(`  ✔  ${msg}`); }
function warn(msg) { console.warn(`  ⚠  ${msg}`); }
function err(msg)  { console.error(`  ✖  ${msg}`); }

async function login() {
  console.log('\n[1/3] Authenticating as SUPER_ADMIN…');
  const res = await request('POST', '/api/v1/auth/login', SUPER_ADMIN, null);
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`Login failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  const token = res.body?.data?.access_token || res.body?.data?.accessToken;
  if (!token) throw new Error('No access_token in login response');
  const payload  = jwtPayload(token);
  const userUuid = payload.uuid || payload.sub || payload.id || payload.userId;
  if (!userUuid) throw new Error(`Could not extract user UUID from JWT. Payload: ${JSON.stringify(payload)}`);
  log(`Authenticated. UUID=${userUuid}`);
  return { token, userUuid };
}

async function seedCategories(token, userUuid) {
  console.log('\n[2/3] Creating settings categories…');
  const categoryMap = {};
  for (const cat of CATEGORIES) {
    const res = await request('POST', '/api/v1/settings/categories', cat, token, userUuid);
    if (res.status === 409 || res.status === 422) {
      warn(`Category "${cat.name}" already exists — fetching existing UUID`);
      // Fetch existing
      const listRes = await request('GET', '/api/v1/settings/categories', null, token, userUuid);
      const existing = (listRes.body?.data || []).find((c) => c.name === cat.name);
      if (existing) categoryMap[cat.name] = existing.uuid;
      else warn(`Could not find UUID for "${cat.name}"`);
    } else if (res.status === 200 || res.status === 201) {
      const uuid = res.body?.data?.uuid || res.body?.uuid;
      categoryMap[cat.name] = uuid;
      log(`Category "${cat.name}" created (${uuid})`);
    } else {
      err(`Failed to create category "${cat.name}": ${res.status} — ${JSON.stringify(res.body)}`);
    }
  }
  return categoryMap;
}

async function seedDefinitions(token, userUuid, categoryMap) {
  console.log('\n[3/3] Creating setting definitions…');
  let created = 0, skipped = 0, failed = 0;

  for (const [catName, defs] of Object.entries(DEFINITIONS)) {
    const category_uuid = categoryMap[catName];
    if (!category_uuid) { warn(`No UUID for category "${catName}" — skipping its definitions`); continue; }

    for (const def of defs) {
      const payload = {
        category_uuid,
        key:              def.key,
        label:            def.label,
        data_type:        def.data_type,
        default_value:    String(def.default_value ?? ''),
        validation_rules: def.validation_rules || null,
        is_user_level:    !!def.is_user_level,
        is_business_level:!!def.is_business_level,
        is_branch_level:  !!def.is_branch_level,
        is_secret:        !!def.is_secret,
        is_system:        !!def.is_system,
      };

      const res = await request('POST', '/api/v1/settings/definitions', payload, token, userUuid);
      if (res.status === 409 || res.status === 422) {
        warn(`  Definition "${catName}.${def.key}" already exists — skipping`);
        skipped++;
      } else if (res.status === 200 || res.status === 201) {
        log(`  [${catName}] ${def.key} (${def.data_type}) = "${def.default_value}"`);
        created++;
      } else {
        err(`  Failed [${catName}] ${def.key}: ${res.status} — ${JSON.stringify(res.body).slice(0, 200)}`);
        failed++;
      }
    }
  }

  console.log(`\n  Summary: ${created} created, ${skipped} skipped, ${failed} failed`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────

(async () => {
  console.log('══════════════════════════════════════════════');
  console.log('  PeekERP — Settings Seeder');
  console.log('  Gateway:', GATEWAY_URL);
  console.log('══════════════════════════════════════════════');

  try {
    const { token, userUuid } = await login();
    const categoryMap = await seedCategories(token, userUuid);
    await seedDefinitions(token, userUuid, categoryMap);
    console.log('\n✅ Settings seeding complete!\n');
  } catch (e) {
    console.error('\n❌ Seeding failed:', e.message);
    process.exit(1);
  }
})();
