/**
 * seed-settings-direct.js
 *
 * Seeds settings categories & definitions directly via Sequelize (core-system DB).
 * Bypasses the API layer — use when the HTTP seeder can't reach the server.
 *
 * Usage (from peek_erp_system_backend/):
 *   node scripts/seed-settings-direct.js
 */

require('dotenv').config({ path: 'apps/core-system/.env' });

// Bootstrap core-system Sequelize
const { Sequelize, DataTypes } = require('sequelize');
const { v4: uuidv4 } = require('uuid');

// created_by has an FK to users, so attribute the rows to a user that exists in
// this database (the bootstrap system user by default).
const SEED_USER_EMAIL = process.env.SETTINGS_SEED_USER_EMAIL || 'system@internal.local';
let SUPER_ADMIN_UUID;

const seq = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host:    process.env.DB_HOST || 'localhost',
    port:    parseInt(process.env.DB_PORT) || 5432,
    dialect: 'postgres',
    logging: false,
  },
);

// ── Minimal model definitions (no associations needed) ───────────────────────

const SettingsCategory = seq.define('SettingsCategory', {
  uuid:        { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name:        { type: DataTypes.STRING(100) },
  description: { type: DataTypes.TEXT, allowNull: true },
  created_by:  { type: DataTypes.UUID },
  updated_by:  { type: DataTypes.UUID, allowNull: true },
  deleted_by:  { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'settings_category',
  timestamps: true,
  paranoid: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  deletedAt: 'deleted_at',
});

const Setting = seq.define('Setting', {
  uuid:             { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  category_uuid:    { type: DataTypes.UUID },
  key:              { type: DataTypes.STRING(100) },
  label:            { type: DataTypes.STRING(100), allowNull: true },
  data_type:        { type: DataTypes.STRING(20) },
  default_value:    { type: DataTypes.TEXT, allowNull: true },
  validation_rules: { type: DataTypes.JSON, allowNull: true },
  is_user_level:    { type: DataTypes.BOOLEAN, defaultValue: false },
  is_business_level:{ type: DataTypes.BOOLEAN, defaultValue: false },
  is_branch_level:  { type: DataTypes.BOOLEAN, defaultValue: false },
  is_secret:        { type: DataTypes.BOOLEAN, defaultValue: false },
  is_system:        { type: DataTypes.BOOLEAN, defaultValue: false },
  created_by:       { type: DataTypes.UUID },
  updated_by:       { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'settings',
  timestamps: true,
  paranoid: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  deletedAt: 'deleted_at',
  indexes: [{ unique: true, fields: ['category_uuid', 'key'] }],
});

// ── Catalogue ─────────────────────────────────────────────────────────────────

const CATEGORIES = [
  { name: 'General',      description: 'Core business identity, currency, and regional settings' },
  { name: 'Sales',        description: 'Sales workflow, discounts, payment methods, and checkout rules' },
  { name: 'Purchase',     description: 'Purchase order processing and supplier requirements' },
  { name: 'Inventory',    description: 'Stock thresholds, expiry tracking, and batch management' },
  { name: 'Finance',      description: 'Credit terms, cheque clearing, and financial controls' },
  { name: 'Installment',  description: 'Hire-purchase rates, down-payment limits, and contract rules' },
  { name: 'Printing',     description: 'Paper size of bills and quotations, quotation terms and the authorised signature' },
  { name: 'Notification', description: 'Alert thresholds, scheduler intervals, and channel switches' },
  { name: 'Dashboard',    description: 'User-level analytics and display preferences' },
  { name: 'AI Assistant', description: 'Peek Intelligence: answer language, answer length and monthly usage limit' },
];

const DEFINITIONS = {
  General: [
    { key: 'currency_code',        label: 'Currency Code',                 data_type: 'string',  default_value: 'LKR',                             is_business_level: true,  validation_rules: { maxLength: 10 } },
    { key: 'currency_symbol',      label: 'Currency Symbol',               data_type: 'string',  default_value: 'Rs',                              is_business_level: true,  validation_rules: { maxLength: 5 } },
    { key: 'date_format',          label: 'Date Format',                   data_type: 'select',  default_value: 'DD/MM/YYYY',                      is_business_level: true,  validation_rules: { options: ['DD/MM/YYYY','MM/DD/YYYY','YYYY-MM-DD'] } },
    { key: 'timezone',             label: 'Timezone',                      data_type: 'string',  default_value: 'Asia/Colombo',                    is_business_level: true },
    { key: 'tax_enabled',          label: 'Tax Enabled',                   data_type: 'boolean', default_value: 'false',                           is_business_level: true },
    { key: 'tax_percentage',       label: 'Tax Percentage (%)',            data_type: 'number',  default_value: '0',                               is_business_level: true,  validation_rules: { min: 0, max: 100 } },
  ],
  Sales: [
    { key: 'allow_credit_sales',       label: 'Allow Credit Sales',              data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'allow_cheque_payments',    label: 'Allow Cheque Payments',           data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'allow_installment_sales',  label: 'Allow Installment (HP) Sales',   data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'allow_discounts',          label: 'Allow Discounts',                 data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'max_discount_percentage',  label: 'Max Staff Discount (% of profit)',    data_type: 'number',  default_value: '5',    is_business_level: true, validation_rules: { min: 0, max: 100 } },
    { key: 'allow_price_override',     label: 'Allow Manual Price Override',     data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'default_credit_days',      label: 'Default Credit Due Days',         data_type: 'number',  default_value: '30',    is_business_level: true, validation_rules: { min: 1, max: 365 } },
    { key: 'receipt_footer_text',      label: 'Receipt Footer Message',          data_type: 'string',  default_value: 'Thank you for shopping with us!', is_business_level: true, validation_rules: { maxLength: 200 } },
    { key: 'require_customer_on_sale', label: 'Require Customer on Sale',        data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'allow_draft_sales',        label: 'Allow Saving Sales as Draft',     data_type: 'boolean', default_value: 'true',  is_business_level: true },
  ],
  Purchase: [
    { key: 'require_supplier_on_purchase', label: 'Require Supplier on Purchase',       data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'auto_update_selling_price',    label: 'Auto-Update Selling Price on Receive', data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'default_purchase_terms_days',  label: 'Default Payment Terms (days)',        data_type: 'number',  default_value: '30',    is_business_level: true, validation_rules: { min: 0, max: 365 } },
  ],
  Inventory: [
    { key: 'low_stock_threshold',    label: 'Low-Stock Alert Threshold (units)', data_type: 'number',  default_value: '10',    is_business_level: true, validation_rules: { min: 0 } },
    { key: 'expiry_alert_days',      label: 'Expiry Alert Window (days)',        data_type: 'number',  default_value: '30',    is_business_level: true, validation_rules: { min: 1 } },
    { key: 'allow_negative_stock',   label: 'Allow Negative Stock',              data_type: 'boolean', default_value: 'false', is_business_level: true },
    { key: 'enable_expiry_tracking', label: 'Enable Expiry Date Tracking',       data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'enable_batch_tracking',  label: 'Enable Batch / Lot Tracking',       data_type: 'boolean', default_value: 'true',  is_business_level: true },
  ],
  Finance: [
    { key: 'credit_grace_period_days',  label: 'Credit Grace Period (days)',       data_type: 'number',  default_value: '0',    is_business_level: true, validation_rules: { min: 0 } },
    { key: 'enable_cheque_clearing',    label: 'Enable Cheque Clearing Tracking', data_type: 'boolean', default_value: 'true', is_business_level: true },
    { key: 'default_payment_terms',     label: 'Default Payment Terms (days)',     data_type: 'number',  default_value: '30',   is_business_level: true, validation_rules: { min: 0 } },
    { key: 'overdraft_alert_threshold', label: 'Cash Overdraft Alert Threshold',   data_type: 'number',  default_value: '0',    is_business_level: true, validation_rules: { min: 0 } },
  ],
  Installment: [
    { key: 'default_interest_rate',       label: 'Default Interest Rate (%)',        data_type: 'number',  default_value: '0',    is_business_level: true, validation_rules: { min: 0, max: 100 } },
    { key: 'min_down_payment_percentage', label: 'Minimum Down Payment (%)',          data_type: 'number',  default_value: '20',   is_business_level: true, validation_rules: { min: 0, max: 100 } },
    { key: 'max_installment_months',      label: 'Maximum Installment Period (mo)',   data_type: 'number',  default_value: '24',   is_business_level: true, validation_rules: { min: 1, max: 120 } },
    { key: 'allow_early_settlement',      label: 'Allow Early Settlement',            data_type: 'boolean', default_value: 'true', is_business_level: true },
    { key: 'early_settlement_discount',   label: 'Early Settlement Discount (%)',     data_type: 'number',  default_value: '0',    is_business_level: true, validation_rules: { min: 0, max: 100 } },
    { key: 'arrears_interest_rate',       label: 'Arrears Interest (% per month)',    data_type: 'number',  default_value: '3',    is_business_level: true, validation_rules: { min: 0, max: 100, step: 0.1 } },
    { key: 'arrears_tax_percentage',      label: 'Special Tax on Arrears Interest (%)', data_type: 'number', default_value: '18',  is_business_level: true, validation_rules: { min: 0, max: 100, step: 0.1 } },
    { key: 'arrears_free_days',           label: 'Days Late Without Interest',        data_type: 'number',  default_value: '0',    is_business_level: true, validation_rules: { min: 0, max: 60 } },
  ],
  Printing: [
    { key: 'bill_paper_size',           label: 'Bill Paper Size',                       data_type: 'select',  default_value: '80mm', is_business_level: true, validation_rules: { options: ['80mm', 'A4'] } },
    { key: 'quotation_paper_size',      label: 'Quotation Paper Size',                  data_type: 'select',  default_value: 'A4',   is_business_level: true, validation_rules: { options: ['A4', '80mm'] } },
    { key: 'quotation_valid_days',      label: 'Quotation Valid For (days)',            data_type: 'number',  default_value: '14',   is_business_level: true, validation_rules: { min: 1, max: 365 } },
    { key: 'quotation_terms',           label: 'Quotation Terms',                       data_type: 'string',  default_value: 'Prices are valid until the date above and while stocks last.', is_business_level: true, validation_rules: { maxLength: 500 } },
    { key: 'quotation_sign_enabled',    label: 'Authorised Signature on Quotations',    data_type: 'boolean', default_value: 'true', is_business_level: true },
    { key: 'quotation_signatory_name',  label: 'Authorised Person: Name',               data_type: 'string',  default_value: '',     is_business_level: true, validation_rules: { maxLength: 100 } },
    { key: 'quotation_signatory_title', label: 'Authorised Person: Position',           data_type: 'string',  default_value: '',     is_business_level: true, validation_rules: { maxLength: 100 } },
    { key: 'quotation_signature_image', label: 'Authorised Person: Signature',          data_type: 'string',  default_value: '',     is_business_level: true, validation_rules: { format: 'signature', maxLength: 60000 } },
  ],
  Notification: [
    { key: 'high_value_sale_threshold',     label: 'High-Value Sale Alert Threshold',  data_type: 'number',  default_value: '50000', is_business_level: true, validation_rules: { min: 0 } },
    { key: 'stock_alert_enabled',           label: 'Stock Level Alerts Enabled',       data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'credit_overdue_alert_enabled',  label: 'Credit Overdue Alerts Enabled',    data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'installment_due_alert_enabled', label: 'Installment Due Alerts Enabled',   data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'expiry_alert_enabled',          label: 'Product Expiry Alerts Enabled',    data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'scheduler_interval_hours',      label: 'Scheduler Check Interval (hours)', data_type: 'number',  default_value: '1',     is_business_level: true, is_system: true, validation_rules: { min: 1, max: 24 } },
    { key: 'sale_sms_enabled',              label: 'SMS Receipt to Customers',         data_type: 'boolean', default_value: 'true',  is_business_level: true },
    { key: 'sale_sms_text',                 label: 'SMS Receipt Text ({name}, {bill}, {amount})', data_type: 'string', default_value: 'Dear {name}, thank you for your purchase. Bill {bill}, Total LKR {amount}. We look forward to serving you again.', is_business_level: true, validation_rules: { maxLength: 300 } },
  ],
  Dashboard: [
    { key: 'default_date_range_days',      label: 'Default Date Range (days)',      data_type: 'number',  default_value: '30',   is_user_level: true, validation_rules: { min: 1, max: 365 } },
    { key: 'analytics_comparison_enabled', label: 'Show Comparison Period',         data_type: 'boolean', default_value: 'true', is_user_level: true },
    { key: 'show_revenue_chart',           label: 'Show Revenue Overview Chart',    data_type: 'boolean', default_value: 'true', is_user_level: true },
    { key: 'analytics_page_size',          label: 'Analytics Page Size',            data_type: 'number',  default_value: '30',   is_user_level: true, validation_rules: { min: 10, max: 100 } },
  ],
  'AI Assistant': [
    { key: 'ai_language',            label: 'AI Answer Language',                data_type: 'select',  default_value: 'Auto',    is_business_level: true, is_user_level: true, validation_rules: { options: ['Auto', 'English', 'Tamil', 'Sinhala'] } },
    { key: 'ai_answer_style',        label: 'AI Answer Length',                  data_type: 'select',  default_value: 'Short',   is_business_level: true, is_user_level: true, validation_rules: { options: ['Short', 'Detailed'] } },
    { key: 'ai_enabled',             label: 'AI Assistant Enabled',              data_type: 'boolean', default_value: 'true',    is_business_level: true },
    { key: 'ai_monthly_token_limit', label: 'Monthly AI Token Limit (0 = none)', data_type: 'number',  default_value: '2000000', is_business_level: true, validation_rules: { min: 0, max: 1000000000 } },
  ],
};

// ── Main ──────────────────────────────────────────────────────────────────────

(async () => {
  console.log('\n══════════════════════════════════════');
  console.log('  PeekERP — Direct DB Settings Seeder');
  console.log('══════════════════════════════════════\n');

  try {
    await seq.authenticate();
    console.log('✔ Connected to core-system DB\n');
  } catch (e) {
    console.error('✖ DB connection failed:', e.message);
    process.exit(1);
  }

  const [seedUser] = await seq.query('SELECT uuid FROM users WHERE email = :email LIMIT 1', {
    replacements: { email: SEED_USER_EMAIL },
    type: Sequelize.QueryTypes.SELECT,
  });
  if (!seedUser) {
    console.error(`✖ Seed user ${SEED_USER_EMAIL} not found — run the user seeders first`);
    process.exit(1);
  }
  SUPER_ADMIN_UUID = seedUser.uuid;

  const categoryMap = {};

  console.log('[1/2] Upserting categories…');
  for (const cat of CATEGORIES) {
    const [record, created] = await SettingsCategory.findOrCreate({
      where: { name: cat.name },
      defaults: { ...cat, created_by: SUPER_ADMIN_UUID },
    });
    categoryMap[cat.name] = record.uuid;
    console.log(`  ${created ? '✔ Created' : '- Exists '}: ${cat.name} (${record.uuid})`);
  }

  console.log('\n[2/2] Upserting definitions…');
  let created = 0, skipped = 0;
  for (const [catName, defs] of Object.entries(DEFINITIONS)) {
    const category_uuid = categoryMap[catName];
    for (const def of defs) {
      const [, wasCreated] = await Setting.findOrCreate({
        where:    { category_uuid, key: def.key },
        defaults: {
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
          created_by:       SUPER_ADMIN_UUID,
        },
      });
      if (wasCreated) {
        console.log(`  ✔ [${catName}] ${def.key}`);
        created++;
      } else {
        skipped++;
      }
    }
  }

  console.log(`\n  Done — ${created} created, ${skipped} already existed`);
  await seq.close();
  console.log('\n✅ Seeding complete!\n');
})();
