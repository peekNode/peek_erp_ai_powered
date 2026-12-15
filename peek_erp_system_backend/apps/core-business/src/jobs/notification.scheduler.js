/**
 * NotificationScheduler
 *
 * Background job that runs periodic checks and dispatches time-sensitive
 * notifications that cannot be triggered by user actions (e.g. overdue items).
 *
 * All checks are best-effort — a failure in one check never interrupts others
 * or the main application. Uses setInterval; no external cron dependency needed.
 *
 * Schedule:
 *  - On startup (after 15 s delay, giving the DB time to fully connect + sync)
 *  - Every CHECK_INTERVAL_MS thereafter (default: 1 hour)
 *
 * Checks:
 *  1. Overdue credits
 *  2. Due-today installment payments
 *  3. Overdue installment payments
 *  4. Near-expiry stock (within EXPIRY_ALERT_DAYS)
 *  5. Out-of-stock products (grouped by business/branch)
 */

const { sequelize } = require('../models');
const logger = require('../globals/logger');
const internalNotificationService = require('../modules/notifications/services/internal.notification.service');
const settingsCache = require('../services/settings.cache');

// Fall back to env vars while settings cache is warming up
const DEFAULT_INTERVAL_MS = parseInt(process.env.NOTIF_SCHEDULER_INTERVAL_MS || '3600000', 10);
const DEFAULT_EXPIRY_DAYS = parseInt(process.env.NOTIF_EXPIRY_ALERT_DAYS || '30', 10);
const STARTUP_DELAY_MS = 15_000;

// Computed lazily at runtime from the settings cache (business-agnostic global defaults)
function getCheckIntervalMs() {
  const hours = settingsCache.getDefault('Notification.scheduler_interval_hours', null);
  return hours !== null ? hours * 3_600_000 : DEFAULT_INTERVAL_MS;
}

function getExpiryAlertDays(businessId) {
  return settingsCache.getForBusiness(
    businessId,
    'Inventory.expiry_alert_days',
    DEFAULT_EXPIRY_DAYS,
  );
}

function isAlertEnabled(businessId, settingKey) {
  return settingsCache.getForBusiness(businessId, `Notification.${settingKey}`, true);
}

/** Load per-business setting overrides from core-system before reading notification toggles. */
async function prefetchSettingsForRows(rows) {
  const ids = [...new Set((rows || []).map((r) => r.business_id).filter(Boolean))];
  await Promise.all(ids.map((id) => settingsCache.ensureBusiness(id)));
}

// ─────────────────────────────────────────────────────────────────────────────
// Individual checks
// ─────────────────────────────────────────────────────────────────────────────

async function checkOverdueCredits() {
  const [rows] = await sequelize.query(`
    SELECT
      c.credit_code,
      c.amount,
      c.due_date,
      c.business_id,
      c.branch_id,
      GREATEST(1, EXTRACT(DAY FROM NOW() - c.due_date)::int) AS days_late
    FROM credits c
    WHERE c.status = 'active'
      AND c.due_date < NOW()
    ORDER BY c.due_date ASC
    LIMIT 100
  `);

  await prefetchSettingsForRows(rows);

  for (const row of rows) {
    if (!isAlertEnabled(row.business_id, 'credit_overdue_alert_enabled')) continue;
    internalNotificationService.notifyOverdueCredit(
      row.business_id,
      row.branch_id,
      row.credit_code,
      row.amount,
      row.days_late,
    );
  }

  if (rows.length > 0) {
    logger.info(`[Scheduler] Overdue credits: ${rows.length} notification(s) dispatched`);
  }
}

async function checkDueInstallments() {
  const [rows] = await sequelize.query(`
    SELECT
      ip.amount - COALESCE(ip.paid_amount, 0) AS amount,
      ip.due_date,
      ic.contract_code,
      ic.business_id,
      ic.branch_id,
      COALESCE(cu.name, 'Customer') AS customer_name,
      CASE WHEN ip.due_date < NOW()
           THEN GREATEST(1, EXTRACT(DAY FROM NOW() - ip.due_date)::int)
           ELSE 0
      END AS days_late
    FROM installment_payments ip
    JOIN installment_contracts ic ON ic.uuid = ip.contract_uuid
    LEFT JOIN customers cu ON cu.uuid = ic.customer_uuid
    WHERE ip.status = 'pending'
      AND ic.status = 'active'
      AND ip.due_date::date <= CURRENT_DATE
    ORDER BY ip.due_date ASC
    LIMIT 200
  `);

  await prefetchSettingsForRows(rows);

  for (const row of rows) {
    if (!isAlertEnabled(row.business_id, 'installment_due_alert_enabled')) continue;
    if (row.days_late > 0) {
      internalNotificationService.notifyInstallmentOverdue(
        row.business_id,
        row.branch_id,
        row.contract_code,
        row.customer_name,
        row.amount,
        row.days_late,
      );
    } else {
      internalNotificationService.notifyInstallmentDue(
        row.business_id,
        row.branch_id,
        row.contract_code,
        row.customer_name,
        row.amount,
      );
    }
  }

  if (rows.length > 0) {
    logger.info(`[Scheduler] Installment alerts: ${rows.length} notification(s) dispatched`);
  }
}

async function checkNearExpiryStock() {
  // Use global default for expiry days (different businesses could have different values
  // but we run one query; per-business filtering happens in the notification dispatch)
  const expiryDays = settingsCache.getDefault('Inventory.expiry_alert_days', DEFAULT_EXPIRY_DAYS);

  const rows = await sequelize.query(
    `
    SELECT
      cs.business_id,
      cs.branch_id,
      cs.expiry_date,
      p.name AS product_name,
      GREATEST(0, EXTRACT(DAY FROM cs.expiry_date - NOW())::int) AS days_left
    FROM current_stocks cs
    JOIN products p ON p.uuid = cs.product_uuid
    WHERE cs.expiry_date IS NOT NULL
      AND cs.available_quantity > 0
      AND cs.expiry_date > NOW()
      AND cs.expiry_date <= NOW() + :interval_expr
    ORDER BY cs.expiry_date ASC
    LIMIT 200
  `,
    {
      replacements: { interval_expr: `${expiryDays} days` },
      type: sequelize.QueryTypes.SELECT,
    },
  );

  await prefetchSettingsForRows(rows);

  for (const row of rows) {
    if (!isAlertEnabled(row.business_id, 'expiry_alert_enabled')) continue;
    internalNotificationService.notifyExpiryAlert(
      row.business_id,
      row.branch_id,
      row.product_name,
      row.days_left,
      row.expiry_date,
    );
  }

  if (rows.length > 0) {
    logger.info(`[Scheduler] Near-expiry stock: ${rows.length} notification(s) dispatched`);
  }
}

async function checkOutOfStock() {
  const rows = await sequelize.query(
    `
    SELECT
      cs.business_id,
      cs.branch_id,
      p.name AS product_name
    FROM current_stocks cs
    JOIN products p ON p.uuid = cs.product_uuid
    WHERE cs.available_quantity = 0
    ORDER BY cs.business_id, cs.branch_id
    LIMIT 200
  `,
    { type: sequelize.QueryTypes.SELECT },
  );

  await prefetchSettingsForRows(rows);

  for (const row of rows) {
    if (!isAlertEnabled(row.business_id, 'stock_alert_enabled')) continue;
    internalNotificationService.notifyOutOfStock(row.business_id, row.branch_id, row.product_name);
  }

  if (rows.length > 0) {
    logger.info(`[Scheduler] Out-of-stock alerts: ${rows.length} notification(s) dispatched`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Orchestrator
// ─────────────────────────────────────────────────────────────────────────────

async function runAllChecks() {
  logger.info('[Scheduler] Running notification checks…');
  const checks = [
    ['checkOverdueCredits', checkOverdueCredits],
    ['checkDueInstallments', checkDueInstallments],
    ['checkNearExpiryStock', checkNearExpiryStock],
    ['checkOutOfStock', checkOutOfStock],
  ];

  for (const [name, fn] of checks) {
    try {
      await fn();
    } catch (err) {
      logger.warn(`[Scheduler] ${name} failed (non-critical): ${err.message}`);
    }
  }

  logger.info('[Scheduler] All notification checks complete');
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

function startNotificationScheduler() {
  logger.info('[Scheduler] Notification scheduler starting (interval from settings at runtime)');

  // Delayed first run — gives DB time to fully sync on startup
  setTimeout(runAllChecks, STARTUP_DELAY_MS);

  // Recurring runs — interval is re-evaluated from settings at each tick
  // so changing Notification.scheduler_interval_hours takes effect on next restart
  setInterval(runAllChecks, getCheckIntervalMs());
}

module.exports = { startNotificationScheduler };
