const { QueryTypes } = require('sequelize');
const { sequelize, CurrentStock, Supplier, StockAdjustment, StockAdjustmentItem } = require('../../../models');
const stockAdjustmentRepository = require('../repositories/stockAdjustment.repository');
const stockMovementService = require('./stockMovement.service');
const creditRepository = require('../../finance/repositories/credit.repository');
const cashProcessor = require('../../finance/processors/cash.processor');
const settingsCache = require('../../../services/settings.cache');
const { currentBranchScope } = require('../../../utils/requestContext');
const { generateCode } = require('../../../utils/codeGenerator');
const { uniqueRef } = require('../../../utils/uniqueRef');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const internalAnalyticsService = require('../../analytics/services/internal.service');

const DEFAULT_ALERT_DAYS = parseInt(process.env.NOTIF_EXPIRY_ALERT_DAYS || '30', 10);
const r2 = (n) => Math.round(n * 100) / 100;
const r3 = (n) => Math.round(n * 1000) / 1000;
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

/** What each action records against the batch. */
const ACTION_LABEL = {
  dispose: 'disposed',
  return: 'returned',
  replace: 'replaced',
  handled: 'handled',
};

function alertDays(businessId) {
  return parseInt(settingsCache.getForBusiness(businessId, 'Inventory.expiry_alert_days', DEFAULT_ALERT_DAYS), 10) || DEFAULT_ALERT_DAYS;
}

/**
 * Expiring and expired stock, and what was done about it.
 *
 * A batch is open while it has stock, an expiry date within the alert window (or past) and no
 * action. Dispose, return and replace take its stock out through a stock adjustment, with the
 * money side recorded as the app records it elsewhere (a loss, a supplier credit or cash in).
 */
class ExpiryService {
  async list(businessId, query) {
    await settingsCache.ensureBusiness(businessId);
    const days = alertDays(businessId);
    const { status = 'open', search, page = 1, limit = 50 } = query;
    const scope = currentBranchScope();
    const branch = query.branch_id || null;
    const replacements = { businessId, days, scope, branch, search: search ? `%${search}%` : null, limit, offset: (page - 1) * limit };

    const where = `
     WHERE cs.business_id = :businessId
       AND cs.expiry_date IS NOT NULL
       ${scope ? 'AND cs.branch_id IN (:scope)' : ''}
       ${branch ? 'AND cs.branch_id = :branch' : ''}
       ${search ? 'AND (p.name ILIKE :search OR p.product_code ILIKE :search OR p.barcode ILIKE :search)' : ''}`;
    const open = 'cs.expiry_action IS NULL AND cs.available_quantity > 0 AND cs.expiry_date <= CURRENT_DATE + :days';
    const filter = {
      open,
      expired: `${open} AND cs.expiry_date <= CURRENT_DATE`,
      soon: `${open} AND cs.expiry_date > CURRENT_DATE`,
      handled: 'cs.expiry_action IS NOT NULL',
    }[status];
    if (!filter) throw ApiError.badRequest(`Unknown status ${status}`);

    // the supplier this product was last bought from, offered for a return
    const list = await sequelize.query(
      `SELECT cs.uuid, cs.branch_id, cs.product_uuid, p.name AS product_name, p.product_code, p.unit,
              cs.expiry_date, (cs.expiry_date - CURRENT_DATE) AS days_left,
              cs.available_quantity, cs.purchase_price, cs.selling_price,
              ROUND(cs.available_quantity * COALESCE(cs.purchase_price, 0), 2) AS cost_value,
              cs.expiry_action, cs.expiry_action_note, cs.expiry_action_at,
              ls.supplier_uuid AS last_supplier_uuid, ls.supplier_name AS last_supplier_name
         FROM current_stocks cs
         JOIN products p ON p.uuid = cs.product_uuid
         LEFT JOIN LATERAL (
           SELECT pu.supplier_uuid, s.name AS supplier_name
             FROM purchase_items pi
             JOIN purchases pu ON pu.uuid = pi.purchase_uuid
             JOIN suppliers s ON s.uuid = pu.supplier_uuid
            WHERE pi.stock_uuid = cs.product_uuid AND pu.business_id = cs.business_id AND pu.deleted_at IS NULL
            ORDER BY pu.purchased_at DESC NULLS LAST
            LIMIT 1
         ) ls ON true
        ${where} AND ${filter}
        ORDER BY ${status === 'handled' ? 'cs.expiry_action_at DESC' : 'cs.expiry_date ASC, p.name'}
        LIMIT :limit OFFSET :offset`,
      { replacements, type: QueryTypes.SELECT },
    );

    const [summary] = await sequelize.query(
      `SELECT COUNT(*) FILTER (WHERE ${open} AND cs.expiry_date <= CURRENT_DATE) AS expired_count,
              COALESCE(SUM(cs.available_quantity * COALESCE(cs.purchase_price, 0)) FILTER (WHERE ${open} AND cs.expiry_date <= CURRENT_DATE), 0) AS expired_value,
              COUNT(*) FILTER (WHERE ${open} AND cs.expiry_date > CURRENT_DATE) AS soon_count,
              COALESCE(SUM(cs.available_quantity * COALESCE(cs.purchase_price, 0)) FILTER (WHERE ${open} AND cs.expiry_date > CURRENT_DATE), 0) AS soon_value,
              COUNT(*) FILTER (WHERE cs.expiry_action IS NOT NULL) AS handled_count,
              COUNT(*) FILTER (WHERE ${filter}) AS total
         FROM current_stocks cs
         JOIN products p ON p.uuid = cs.product_uuid
        ${where}`,
      { replacements, type: QueryTypes.SELECT },
    );
    const n = (v) => Number(v) || 0;
    return {
      batches: list,
      summary: {
        alert_days: days,
        expired_count: n(summary.expired_count),
        expired_value: r2(n(summary.expired_value)),
        soon_count: n(summary.soon_count),
        soon_value: r2(n(summary.soon_value)),
        handled_count: n(summary.handled_count),
      },
      meta: { total: n(summary.total), page, limit, total_pages: Math.ceil(n(summary.total) / limit) },
    };
  }

  /**
   * One action on one or more batches, all or nothing.
   * dispose: expired_disposal adjustment, its cost is a loss.
   * return: supplier_return adjustment; the supplier owes the cost (a receivable credit) or pays it in cash now.
   * replace: supplier_return adjustment that takes the expired goods out and puts the same quantity
   *          in as a new batch with the new expiry date; no money changes hands.
   * handled: the stock stays (e.g. sold at a discount); only the note is kept.
   * fix_date: the expiry date was wrong; the batch is judged again on the new date.
   */
  async act(businessId, userId, payload) {
    const { action, stock_uuids, note, supplier_uuid, settlement, due_date, new_expiry_date } = payload;
    const t = await sequelize.transaction();
    try {
      const scope = currentBranchScope();
      const batches = await CurrentStock.findAll({ where: { uuid: stock_uuids, business_id: businessId }, transaction: t, lock: t.LOCK.UPDATE });
      if (batches.length !== new Set(stock_uuids).size) throw ApiError.notFound('Some stock batches were not found.');
      if (scope && batches.some((b) => !scope.includes(b.branch_id))) throw ApiError.forbidden('A batch belongs to a branch you cannot change.');
      if (batches.some((b) => !b.expiry_date)) throw ApiError.badRequest('Only batches with an expiry date can be handled here.');

      let supplier = null;
      if (action === 'return' || action === 'replace') {
        supplier = await Supplier.findOne({ where: { uuid: supplier_uuid, business_id: businessId }, transaction: t });
        if (!supplier) throw ApiError.badRequest('Supplier not found.');
      }

      if (action === 'fix_date') {
        await CurrentStock.update(
          { expiry_date: new_expiry_date, expiry_action: null, expiry_action_note: null, expiry_action_at: null, expiry_action_by: null, expiry_alerted_on: null },
          { where: { uuid: stock_uuids }, transaction: t },
        );
        await t.commit();
        return { action, batches: batches.length };
      }

      const result = { action, batches: batches.length, adjustments: [] };
      const losses = [];
      if (action !== 'handled') {
        if (batches.some((b) => !(parseFloat(b.available_quantity) > 0))) throw ApiError.badRequest('A batch has no stock left.');
        // one adjustment per branch, as the adjustment screen keeps them
        const byBranch = {};
        for (const b of batches) (byBranch[b.branch_id] = byBranch[b.branch_id] || []).push(b);
        let value = 0;
        for (const [branchId, list] of Object.entries(byBranch)) {
          const adj = await this._adjust(businessId, userId, branchId, action, list, { note, supplier, new_expiry_date }, t);
          result.adjustments.push(adj.adjustment_code);
          value += adj.value;
          if (action === 'dispose') losses.push([branchId, adj.value]);
          if (action === 'return') await this._settle(businessId, userId, branchId, supplier, adj.value, adj.adjustment_code, { settlement, due_date }, t);
        }
        result.value = r2(value);
      }

      await CurrentStock.update(
        { expiry_action: ACTION_LABEL[action], expiry_action_note: note || null, expiry_action_at: new Date(), expiry_action_by: userId },
        { where: { uuid: stock_uuids }, transaction: t },
      );
      await t.commit();
      for (const [branchId, loss] of losses) {
        internalAnalyticsService.updateStockLossAnalytics(businessId, branchId, new Date(), loss)
          .catch((e) => logger.warn(`Expiry: daily figures not updated: ${e.message}`));
      }
      logger.info(`Expiry: ${action} on ${batches.length} batch(es) for business ${businessId}`);
      return result;
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }

  async _adjust(businessId, userId, branchId, action, batches, { note, supplier, new_expiry_date }, t) {
    const type = action === 'dispose' ? 'expired_disposal' : 'supplier_return';
    const value = r2(batches.reduce((s, b) => s + parseFloat(b.available_quantity) * parseFloat(b.purchase_price || 0), 0));
    const reason = {
      dispose: note || 'Expired stock disposed',
      return: `Expired stock returned to ${supplier?.name}${note ? ` — ${note}` : ''}`,
      replace: `Expired stock replaced by ${supplier?.name}, new expiry ${new_expiry_date}${note ? ` — ${note}` : ''}`,
    }[action].slice(0, 255);
    const adjustment_code = await generateCode('ADJ', businessId, stockAdjustmentRepository);
    const adjustment = await StockAdjustment.create({
      adjustment_code,
      business_id: businessId,
      branch_id: branchId,
      adjustment_type: type,
      connected_party_type: supplier ? 'supplier' : null,
      connected_party_uuid: supplier ? supplier.uuid : null,
      reason,
      status: 'approved',
      total_loss_amount: action === 'dispose' ? value : 0,
      created_by: userId,
      approved_by: userId,
      approved_at: new Date(),
    }, { transaction: t });

    const items = [];
    for (const b of batches) {
      const qty = r3(parseFloat(b.available_quantity));
      items.push({ stock_adjustment_uuid: adjustment.uuid, product_uuid: b.product_uuid, stock_uuid: b.uuid, quantity: qty, adjustment_type: 'decrease', purchase_price: b.purchase_price });
      await stockMovementService.recordMovement(businessId, userId, {
        movement_code: uniqueRef('MOV-EXP'),
        branch_id: branchId,
        product_uuid: b.product_uuid,
        stock_uuid: b.uuid,
        movement_type: 'adjustment',
        movement_direction: 'out',
        quantity: qty,
        purchase_price: b.purchase_price,
        reference_type: 'stock_adjustment',
        reference_uuid: adjustment.uuid,
        remarks: `[${type}] ${reason}`.slice(0, 255),
      }, t);
      if (action === 'replace') {
        items.push({ stock_adjustment_uuid: adjustment.uuid, product_uuid: b.product_uuid, stock_uuid: null, quantity: qty, adjustment_type: 'increase', purchase_price: b.purchase_price });
        await stockMovementService.recordMovement(businessId, userId, {
          movement_code: uniqueRef('MOV-EXP'),
          branch_id: branchId,
          product_uuid: b.product_uuid,
          movement_type: 'adjustment',
          movement_direction: 'in',
          quantity: qty,
          purchase_price: b.purchase_price,
          selling_price: b.selling_price,
          expiry_date: new_expiry_date,
          reference_type: 'stock_adjustment',
          reference_uuid: adjustment.uuid,
          remarks: `[${type}] Replacement for expired stock`,
        }, t);
        // the fresh batch sells at the same prices as the one it replaces
        await CurrentStock.update(
          { min_price: b.min_price, last_price: b.last_price },
          { where: { business_id: businessId, branch_id: branchId, product_uuid: b.product_uuid, purchase_price: b.purchase_price, expiry_date: new_expiry_date }, transaction: t },
        );
      }
    }
    await StockAdjustmentItem.bulkCreate(items, { transaction: t });
    return { adjustment_code, value };
  }

  /** The supplier owes the cost of returned goods: a receivable credit, or cash received now. */
  async _settle(businessId, userId, branchId, supplier, value, adjustmentCode, { settlement, due_date }, t) {
    if (!(value > 0)) return;
    const reason = `Refund for expired stock returned (${adjustmentCode})`;
    if (settlement === 'cash') {
      await cashProcessor.processCashTransaction(businessId, {
        transaction_code: uniqueRef('CX-EXP'),
        branch_id: branchId,
        transaction_type: 'in',
        amount: value,
        connected_party_type: 'supplier',
        connected_party_uuid: supplier.uuid,
        reason,
        created_by: userId,
      }, t);
    } else {
      await creditRepository.create({
        credit_code: await generateCode('CRD', businessId, creditRepository),
        business_id: businessId,
        branch_id: branchId,
        credit_type: 'receivable',
        amount: value,
        connected_party_type: 'supplier',
        connected_party_uuid: supplier.uuid,
        status: 'active',
        start_date: today(),
        due_date: due_date || addDays(30),
        created_by: userId,
      }, t);
    }
  }
}

module.exports = new ExpiryService();
