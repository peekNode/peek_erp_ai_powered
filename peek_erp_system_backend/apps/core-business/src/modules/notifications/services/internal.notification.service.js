/**
 * InternalNotificationService
 *
 * Fire-and-forget dispatcher that sends notifications to the notification
 * microservice from within core-business.
 *
 * Design rules (same as internalAnalyticsService):
 *  - Never throws — failures are logged as warnings, never propagated.
 *  - Always uses setImmediate so the calling workflow returns first.
 *  - Uses Node's built-in `http` module — no extra dependency.
 *
 * Two delivery modes:
 *  _broadcast(room, …) → POST /internal/socket/emit
 *    Real-time Socket.io delivery to a room (business:X, branch:X, role:X,
 *    global:admins). No DB record. Use for operational broadcasts.
 *
 *  _sendToUser(userId, …) → POST /api/v1/notifications/send
 *    Full pipeline: RabbitMQ → push consumer → DB record + Socket.io.
 *    Use when a persistent, per-user record matters.
 */

const http = require('http');
const logger = require('../../../globals/logger');
const settingsCache = require('../../../services/settings.cache');

const NOTIF_HOST = process.env.NOTIFICATION_SERVICE_HOST || 'localhost';
const NOTIF_PORT = parseInt(process.env.NOTIFICATION_SERVICE_PORT || '3003', 10);
const GATEWAY_SECRET = process.env.GATEWAY_SECRET || 'default-secret';

/** Env-var fallbacks while settings cache is warming up */
const DEFAULT_HIGH_VALUE_THRESHOLD = parseFloat(process.env.HIGH_VALUE_SALE_THRESHOLD || '50000');
const DEFAULT_LOW_STOCK_THRESHOLD = parseInt(process.env.LOW_STOCK_NOTIFY_THRESHOLD || '10', 10);

/** Return per-business high-value threshold (or default) */
function highValueThreshold(businessId) {
  return settingsCache.getForBusiness(
    businessId,
    'Notification.high_value_sale_threshold',
    DEFAULT_HIGH_VALUE_THRESHOLD,
  );
}

/** Return per-business low-stock threshold (or default) */
function lowStockThreshold(businessId) {
  return settingsCache.getForBusiness(
    businessId,
    'Inventory.low_stock_threshold',
    DEFAULT_LOW_STOCK_THRESHOLD,
  );
}

// ─────────────────────────────────────────────────────────────────────────────

class InternalNotificationService {
  /**
   * Raw HTTP POST to the notification service.
   * Errors are passed to `cb(err)`; on success `cb(null, statusCode)`.
   */
  _post(path, body, cb) {
    const data = JSON.stringify(body);
    const req = http.request(
      {
        hostname: NOTIF_HOST,
        port: NOTIF_PORT,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          'x-gateway-secret': GATEWAY_SECRET,
        },
      },
      (res) => {
        res.resume(); // drain socket
        if (cb) cb(null, res.statusCode);
      },
    );
    req.setTimeout(4000, () => req.destroy(new Error('notification timeout')));
    req.on('error', (e) => {
      if (cb) cb(e);
    });
    req.write(data);
    req.end();
  }

  /**
   * Emit a real-time Socket.io event to a named room.
   * Rooms: business:UUID, branch:UUID, role:ROLE_NAME, global:admins
   */
  _broadcast(room, title, body, meta = {}) {
    setImmediate(() => {
      this._post(
        '/internal/socket/emit',
        {
          room,
          event: 'notification:new',
          payload: {
            title,
            body,
            type: meta.type || 'PUSH',
            priority: meta.priority || 'INFO',
            contextType: meta.contextType || meta.type || 'PUSH',
            metadata: meta,
            createdAt: new Date().toISOString(),
          },
        },
        (err) => {
          if (err) logger.warn(`[Notif] Broadcast to ${room} failed: ${err.message}`);
        },
      );
    });
  }

  /**
   * Send through the full RabbitMQ pipeline — creates a DB PushNotification record.
   * Use when you know the specific target user UUID.
   */
  _sendToUser(userId, title, body, meta = {}) {
    setImmediate(() => {
      this._post(
        '/api/v1/notifications/send',
        {
          title,
          message: body,
          channels: ['push'],
          target: { user_uuid: userId },
          meta,
        },
        (err) => {
          if (err) logger.warn(`[Notif] SendToUser ${userId} failed: ${err.message}`);
        },
      );
    });
  }

  /**
   * SMS receipt to the customer of a completed sale (notify.lk via the notification service).
   * The owner switches it off or changes the text in Settings > Notification.
   * Placeholders in the text: {name}, {bill}, {amount}. On a credit bill the amount still due is
   * added at the end.
   */
  sendSaleSms(businessId, { customerUuid, salesNo, amount, creditDue = 0 }) {
    if (!customerUuid) return;
    if (!settingsCache.getForBusiness(businessId, 'Notification.sale_sms_enabled', true)) return;
    setImmediate(async () => {
      try {
        const { Customer } = require('../../../models');
        const customer = await Customer.findOne({
          where: { uuid: customerUuid, business_id: businessId },
          attributes: ['name', 'phone'],
        });
        if (!customer?.phone) return;
        const template = settingsCache.getForBusiness(
          businessId,
          'Notification.sale_sms_text',
          'Dear {name}, thank you for your purchase. Bill {bill}, Total LKR {amount}. We look forward to serving you again.',
        );
        const money = (v) =>
          Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        let message = String(template)
          .replace(/\{name\}/g, customer.name || 'Customer')
          .replace(/\{bill\}/g, salesNo)
          .replace(/\{amount\}/g, money(amount));
        if (Number(creditDue) > 0) message += ` Balance due LKR ${money(creditDue)}.`;
        this._post(
          '/internal/sms/send',
          { to: customer.phone, message, event_type: 'sale_receipt', context: { business_id: businessId, sales_no: salesNo } },
          (err) => {
            if (err) logger.warn(`[Notif] Sale SMS for ${salesNo} failed: ${err.message}`);
          },
        );
      } catch (e) {
        logger.warn(`[Notif] Sale SMS for ${salesNo} failed: ${e.message}`);
      }
    });
  }

  // ── Sales ──────────────────────────────────────────────────────────────────

  notifySaleCompleted(businessId, branchId, salesNo, amount, paymentMethod = 'cash') {
    const fmt = `Rs ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    this._broadcast(
      `business:${businessId}`,
      'Sale Completed',
      `Sale ${salesNo} completed — ${fmt} via ${paymentMethod}`,
      { type: 'ORDER', priority: 'INFO', contextType: 'ORDER', amount, salesNo },
    );
    // High-value threshold reads business overrides from core-system; load cache before comparing.
    setImmediate(() => {
      (async () => {
        try {
          await settingsCache.ensureBusiness(businessId);
          if (Number(amount) >= highValueThreshold(businessId)) {
            this._broadcast(
              'global:admins',
              '⚡ High-Value Sale Alert',
              `A sale worth ${fmt} was completed at branch ${branchId} — immediate review recommended`,
              { type: 'ORDER', priority: 'HIGH', contextType: 'ORDER', amount },
            );
          }
        } catch (e) {
          logger.warn(`[Notif] High-value threshold check skipped: ${e.message}`);
        }
      })();
    });
  }

  notifyReturnApproved(businessId, branchId, returnAmount) {
    const fmt = `Rs ${Number(returnAmount).toFixed(2)}`;
    this._broadcast(
      `branch:${branchId}`,
      'Return Approved',
      `Sales return approved — refund of ${fmt} has been processed`,
      { type: 'ORDER', priority: 'INFO', contextType: 'ORDER' },
    );
  }

  // ── Purchases ─────────────────────────────────────────────────────────────

  notifyPurchaseReceived(businessId, branchId, purchaseNo, totalExpense, itemCount) {
    const fmt = `Rs ${Number(totalExpense).toFixed(2)}`;
    this._broadcast(
      `business:${businessId}`,
      'Purchase Received',
      `Purchase order ${purchaseNo} received — ${itemCount} item(s), total expense: ${fmt}`,
      { type: 'INVENTORY', priority: 'INFO', contextType: 'INVENTORY', purchaseNo, totalExpense },
    );
  }

  // ── Inventory ─────────────────────────────────────────────────────────────

  notifyLowStock(businessId, branchId, productIdentifier, availableQty) {
    this._broadcast(
      `branch:${branchId}`,
      '⚠ Low Stock Warning',
      `Stock for [${productIdentifier}] is critically low — only ${availableQty} unit(s) remaining`,
      { type: 'INVENTORY', priority: 'WARNING', contextType: 'INVENTORY', availableQty },
    );
  }

  notifyOutOfStock(businessId, branchId, productIdentifier) {
    this._broadcast(
      `branch:${branchId}`,
      '🚨 Out of Stock',
      `Product [${productIdentifier}] is completely out of stock — reorder immediately`,
      { type: 'INVENTORY', priority: 'CRITICAL', contextType: 'INVENTORY' },
    );
    this._broadcast(
      `business:${businessId}`,
      '🚨 Out of Stock Alert',
      `Product [${productIdentifier}] is out of stock at branch ${branchId}`,
      { type: 'INVENTORY', priority: 'CRITICAL', contextType: 'INVENTORY' },
    );
  }

  notifyExpiryAlert(businessId, branchId, productName, daysLeft, expiryDate) {
    const dateStr = expiryDate ? new Date(expiryDate).toLocaleDateString() : 'soon';
    this._broadcast(
      `branch:${branchId}`,
      '⏰ Product Near Expiry',
      `"${productName}" expires in ${daysLeft} day(s) on ${dateStr} — action required`,
      {
        type: 'INVENTORY',
        priority: daysLeft <= 7 ? 'CRITICAL' : 'WARNING',
        contextType: 'INVENTORY',
        daysLeft,
        expiryDate,
      },
    );
  }

  /** One message a day per branch: what has expired and what expires soon, with a link to act. */
  notifyExpiryDigest(businessId, branchId, { expired, soon, nearestDays }) {
    const names = (list) => {
      const unique = [...new Set(list)];
      return unique.slice(0, 3).join(', ') + (unique.length > 3 ? ` and ${unique.length - 3} more` : '');
    };
    const parts = [];
    if (expired.length) parts.push(`${expired.length} batch(es) expired: ${names(expired)}`);
    if (soon.length) parts.push(`${soon.length} expire soon (first in ${nearestDays} day(s)): ${names(soon)}`);
    this._broadcast(
      `branch:${branchId}`,
      expired.length ? '⛔ Expired stock needs action' : '⏰ Stock near expiry',
      `${parts.join('. ')}. Dispose, return to the supplier or mark as handled in Inventory → Expiry.`,
      {
        type: 'INVENTORY',
        priority: expired.length || (nearestDays !== null && nearestDays <= 7) ? 'CRITICAL' : 'WARNING',
        contextType: 'INVENTORY',
        expiredCount: expired.length,
        soonCount: soon.length,
      },
    );
  }

  /**
   * Called inside the sales orchestrator immediately after stock is locked.
   * Uses pre-locked batch data — zero extra DB queries.
   */
  checkAndNotifyStockLevel(businessId, branchId, batch, soldQty) {
    setImmediate(() => {
      (async () => {
        try {
          await settingsCache.ensureBusiness(businessId);
          const remaining = parseFloat(batch.available_quantity || 0) - parseFloat(soldQty || 0);
          if (remaining <= 0) {
            this.notifyOutOfStock(businessId, branchId, batch.product_uuid);
          } else if (remaining <= lowStockThreshold(businessId)) {
            this.notifyLowStock(businessId, branchId, batch.product_uuid, remaining);
          }
        } catch (e) {
          logger.warn(`[Notif] Stock-level check skipped: ${e.message}`);
        }
      })();
    });
  }

  // ── Finance ───────────────────────────────────────────────────────────────

  notifyCreditCreated(businessId, branchId, creditCode, amount, dueDate) {
    const fmt = `Rs ${Number(amount).toFixed(2)}`;
    const dateStr = dueDate ? new Date(dueDate).toLocaleDateString() : 'unspecified';
    this._broadcast(
      `business:${businessId}`,
      'Credit Account Opened',
      `Credit ${creditCode} for ${fmt} — payment due: ${dateStr}`,
      { type: 'FINANCE', priority: 'WARNING', contextType: 'FINANCE', creditCode, amount, dueDate },
    );
  }

  notifyOverdueCredit(businessId, branchId, creditCode, amount, daysLate) {
    const fmt = `Rs ${Number(amount).toFixed(2)}`;
    this._broadcast(
      `business:${businessId}`,
      '🔴 Credit Overdue',
      `Credit ${creditCode} of ${fmt} is ${daysLate} day(s) overdue — follow up required`,
      {
        type: 'FINANCE',
        priority: 'CRITICAL',
        contextType: 'FINANCE',
        creditCode,
        amount,
        daysLate,
      },
    );
  }

  // ── Installments ──────────────────────────────────────────────────────────

  notifyInstallmentCreated(businessId, branchId, contractCode, months, emi) {
    const fmt = `Rs ${Number(emi).toFixed(2)}`;
    this._broadcast(
      `business:${businessId}`,
      'HP Contract Created',
      `Installment plan ${contractCode} started — ${months} months × ${fmt}/month`,
      { type: 'FINANCE', priority: 'INFO', contextType: 'FINANCE', contractCode, months, emi },
    );
  }

  notifyInstallmentDue(businessId, branchId, contractCode, customerName, dueAmount) {
    const fmt = `Rs ${Number(dueAmount).toFixed(2)}`;
    this._broadcast(
      `business:${businessId}`,
      '📅 Installment Due Today',
      `${customerName || 'Customer'}'s payment (${contractCode}) of ${fmt} is due today`,
      { type: 'FINANCE', priority: 'WARNING', contextType: 'FINANCE', contractCode, dueAmount },
    );
  }

  notifyInstallmentOverdue(businessId, branchId, contractCode, customerName, dueAmount, daysLate) {
    const fmt = `Rs ${Number(dueAmount).toFixed(2)}`;
    this._broadcast(
      `business:${businessId}`,
      '🔴 Installment Overdue',
      `${customerName || 'Customer'}'s payment (${contractCode}) of ${fmt} is ${daysLate} day(s) overdue`,
      {
        type: 'FINANCE',
        priority: 'CRITICAL',
        contextType: 'FINANCE',
        contractCode,
        dueAmount,
        daysLate,
      },
    );
  }

  // ── User/Role management ──────────────────────────────────────────────────

  notifyRoleAssigned(userId, roleName, assignedBy) {
    this._sendToUser(
      userId,
      'Role Updated',
      `Your role has been updated to "${roleName}" by ${assignedBy || 'an administrator'}`,
      { type: 'USER', priority: 'INFO', contextType: 'USER', roleName },
    );
  }

  // ── System ────────────────────────────────────────────────────────────────

  notifySystemError(businessId, context, errorMessage) {
    this._broadcast('global:admins', '⚠ System Error Detected', `[${context}] ${errorMessage}`, {
      type: 'SYSTEM',
      priority: 'CRITICAL',
      contextType: 'SYSTEM',
    });
  }
}

module.exports = new InternalNotificationService();
