'use strict';

/**
 * The only things the assistant can prepare. Each type names the permissions needed to
 * prepare it and to approve it (on top of AI:ACTION:APPROVE), checks the figures again at
 * the moment of approval, and then goes through the same service as the normal screens.
 * Payments, prices, staff and settings are deliberately not here.
 */

const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const purchaseService = require('../../purchase/services/purchase.service');
const adjustmentService = require('../../inventory/services/stockAdjustment.service');
const { createPurchaseSchema } = require('../../purchase/validators/purchase.validator');
const { createStockAdjustmentSchema } = require('../../inventory/validators/inventory.validator');
const q = require('../data/queries');

const changed = (message) => new ApiError(409, 'ACTION_OUTDATED', message);

function validated(schema, input) {
  const { value, error } = schema.validate(input);
  if (error) throw ApiError.badRequest(error.message);
  return value;
}

/** Every line must still be in stock, in this business and branch, in the expected state. */
async function checkBatches(ctx, branchId, lines, { expired }) {
  const rows = await q.batches(
    { businessId: ctx.businessId, branchIds: [branchId] },
    { day: ctx.day, expired, stockIds: lines.map((l) => l.stock_id) },
  );
  const available = new Map(rows.map((r) => [`${r.stock_id}|${r.product_id}`, r.available]));
  for (const l of lines) {
    const left = available.get(`${l.stock_id}|${l.product_id}`) || 0;
    if (l.quantity > left) throw changed(`${l.product}: only ${left} of this batch can be used now, not ${l.quantity}.`);
  }
}

/** Create and approve a stock adjustment; if the stock cannot be moved, reject the record again. */
async function adjust(ctx, input) {
  const payload = validated(createStockAdjustmentSchema, input);
  const draft = await adjustmentService.createDraft(ctx.businessId, ctx.userId, payload);
  try {
    await adjustmentService.approveAdjustment(draft.uuid, ctx.businessId, ctx.userId);
  } catch (e) {
    await adjustmentService
      .rejectAdjustment(draft.uuid, ctx.businessId, ctx.userId)
      .catch((x) => logger.error(`[ai] adjustment ${draft.uuid} stayed pending: ${x.message}`));
    throw e;
  }
  return { reference: draft.adjustment_code, uuid: draft.uuid };
}

const adjustmentItems = (lines) =>
  lines.map((l) => ({
    product_uuid: l.product_id,
    stock_uuid: l.stock_id,
    quantity: l.quantity,
    adjustment_type: 'decrease',
    purchase_price: l.unit_cost,
  }));

const TYPES = {
  purchase_order: {
    prepare: ['RETAIL:PURCHASE:CREATE'],
    approve: ['RETAIL:PURCHASE:CREATE'],
    columns: 'product on_hand:num per_day:num unit_cost:money',
    async check(ctx, payload, lines) {
      const still = await q.orderable(
        { businessId: ctx.businessId },
        { productIds: lines.map((l) => l.product_id), supplierId: payload.supplier_id },
      );
      if (!still.supplier) throw changed(`${payload.supplier} is no longer an active supplier.`);
      const gone = lines.find((l) => !still.products.has(l.product_id));
      if (gone) throw changed(`${gone.product} is no longer in the product list.`);
    },
    /** An order only: receiving the goods and paying stay separate steps on the Purchases page. */
    async run(ctx, payload, lines) {
      const input = validated(createPurchaseSchema, {
        supplier_uuid: payload.supplier_id,
        status: 'ordered',
        items: lines.map((l) => ({
          stock_uuid: l.product_id,
          quantity: l.quantity,
          purchase_price: l.unit_cost,
          selling_price: l.selling_price,
          min_price: l.min_price,
          last_price: l.last_price,
        })),
      });
      const purchase = await purchaseService.createPurchase(ctx.businessId, payload.branch_id, ctx.userId, input);
      return { reference: purchase.purchase_no, uuid: purchase.uuid };
    },
  },

  stock_transfer: {
    prepare: ['RETAIL:STOCK_MOVEMENT:CREATE'],
    approve: ['RETAIL:STOCK_MOVEMENT:CREATE', 'RETAIL:STOCK_MOVEMENT:UPDATE'],
    columns: 'product expiry_date:date available:num unit_cost:money',
    check: (ctx, payload, lines) => checkBatches(ctx, payload.from_branch_id, lines, { expired: false }),
    run: (ctx, payload, lines) =>
      adjust(ctx, {
        branch_id: payload.from_branch_id,
        destination_branch_id: payload.branch_id,
        adjustment_type: 'branch_transfer',
        reason: 'Transfer prepared by Peek Intelligence',
        items: adjustmentItems(lines),
      }),
  },

  expired_write_off: {
    prepare: ['RETAIL:STOCK_MOVEMENT:CREATE'],
    approve: ['RETAIL:STOCK_MOVEMENT:CREATE', 'RETAIL:STOCK_MOVEMENT:UPDATE'],
    columns: 'product expiry_date:date available:num unit_cost:money',
    check: (ctx, payload, lines) => checkBatches(ctx, payload.branch_id, lines, { expired: true }),
    run: (ctx, payload, lines) =>
      adjust(ctx, {
        branch_id: payload.branch_id,
        adjustment_type: 'expired_disposal',
        reason: 'Expired stock, prepared by Peek Intelligence',
        items: adjustmentItems(lines),
      }),
  },
};

const holds = (permissions, codes) => codes.every((c) => permissions.has(`BACKEND:${c}`));
const mayPrepare = (permissions, type) => holds(permissions, TYPES[type].prepare);
const mayApprove = (permissions, type) => holds(permissions, ['AI:ACTION:APPROVE', ...TYPES[type].approve]);

module.exports = { TYPES, mayPrepare, mayApprove, changed };
