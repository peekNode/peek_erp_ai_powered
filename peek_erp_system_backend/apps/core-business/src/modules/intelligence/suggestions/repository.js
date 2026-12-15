'use strict';

const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../../config/database');
const { withTenant } = require('../db');

module.exports = {
  lastRun: (ctx) =>
    withTenant(ctx, async (q) => {
      const [row] = await q('SELECT updated_at FROM ai.pair_runs');
      return row ? new Date(row.updated_at) : null;
    }),

  replacePairs: (ctx, rows) =>
    withTenant(ctx, async (q) => {
      await q('DELETE FROM ai.product_pairs');
      for (let i = 0; i < rows.length; i += 2000) {
        await q(
          `INSERT INTO ai.product_pairs (business_id, product_id, with_product_id, bills, share, lift)
           SELECT :businessId, r.product_id, r.with_product_id, r.bills, r.share, r.lift
             FROM jsonb_to_recordset(:rows::jsonb) AS r(product_id uuid, with_product_id uuid, bills int, share real, lift real)`,
          { businessId: ctx.businessId, rows: JSON.stringify(rows.slice(i, i + 2000)) },
        );
      }
      await q(
        `INSERT INTO ai.pair_runs (business_id) VALUES (:businessId)
         ON CONFLICT (business_id) DO UPDATE SET updated_at = now()`,
        { businessId: ctx.businessId },
      );
    }),

  pairsFor: (ctx, productIds) =>
    withTenant(ctx, (q) =>
      q(
        `SELECT product_id, with_product_id, share, lift FROM ai.product_pairs
          WHERE product_id IN (:productIds) AND with_product_id NOT IN (:productIds)`,
        { productIds },
      ),
    ),

  /** The batch to sell first of each product that is in stock at this branch, as the billing search returns it. */
  sellable: (businessId, branchId, productIds) =>
    sequelize.query(
      `SELECT DISTINCT ON (cs.product_uuid) cs.uuid, cs.product_uuid, cs.available_quantity::FLOAT AS available_quantity,
              cs.selling_price::FLOAT AS selling_price, COALESCE(cs.min_price, 0)::FLOAT AS min_price,
              COALESCE(cs.purchase_price, 0)::FLOAT AS purchase_price, cs.expiry_date::TEXT AS expiry_date,
              jsonb_build_object('uuid', p.uuid, 'name', p.name, 'sku', p.sku, 'unit', p.unit,
                                 'is_installment_enabled', COALESCE(p.is_installment_enabled, false)) AS product
         FROM current_stocks cs
         JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
        WHERE cs.business_id = :businessId AND cs.branch_id = :branchId AND cs.product_uuid IN (:productIds)
          AND cs.available_quantity >= 1 AND cs.selling_price > 0
          AND (cs.expiry_date IS NULL OR cs.expiry_date >= CURRENT_DATE)
        ORDER BY cs.product_uuid, cs.expiry_date NULLS LAST, cs.created_at`,
      { type: QueryTypes.SELECT, replacements: { businessId, branchId, productIds } },
    ),

  /** Lines of one bill, only when it belongs to this person's business and branch. */
  billLines: (ctx, saleId) =>
    sequelize.query(
      `SELECT s.branch_id, si.product_uuid AS product_id,
              SUM((si.selling_price - COALESCE(si.discount_per_unit, 0)) * si.quantity)::FLOAT AS amount
         FROM sales s JOIN sales_items si ON si.sales_uuid = s.uuid
        WHERE s.uuid = :saleId AND s.business_id = :businessId AND s.created_by = :userId
          AND s.status NOT IN ('draft', 'cancelled') AND s.deleted_at IS NULL
        GROUP BY 1, 2`,
      { type: QueryTypes.SELECT, replacements: { saleId, businessId: ctx.businessId, userId: ctx.userId } },
    ),

  saveResults: (ctx, rows) =>
    withTenant(ctx, async (q) => {
      for (const r of rows) {
        await q(
          `INSERT INTO ai.suggestion_results (business_id, branch_id, sale_id, product_id, added, amount)
           VALUES (:businessId, :branchId, :saleId, :productId, :added, :amount) ON CONFLICT DO NOTHING`,
          { businessId: ctx.businessId, ...r },
        );
      }
    }),

  resultTotals: (ctx, { from, to, branchIds }) =>
    withTenant(ctx, async (q) => {
      const [row] = await q(
        `SELECT COUNT(*) FILTER (WHERE added)::INT AS added, COUNT(*) FILTER (WHERE NOT added)::INT AS removed,
                COUNT(DISTINCT sale_id) FILTER (WHERE added)::INT AS bills, COALESCE(SUM(amount), 0)::FLOAT AS amount
           FROM ai.suggestion_results
          WHERE created_at >= :from::DATE AND created_at < :to::DATE + 1 ${branchIds ? 'AND branch_id IN (:branchIds)' : ''}`,
        { from, to, branchIds },
      );
      return row;
    }),

  /** Businesses that sold something lately, with the time since their last bill. */
  activeBusinesses: () =>
    sequelize.query(
      `SELECT business_id AS id, EXTRACT(EPOCH FROM now() - MAX(created_at)) / 60 AS quiet_minutes
         FROM sales WHERE sold_at > now() - INTERVAL '7 days' GROUP BY 1`,
      { type: QueryTypes.SELECT },
    ),
};
