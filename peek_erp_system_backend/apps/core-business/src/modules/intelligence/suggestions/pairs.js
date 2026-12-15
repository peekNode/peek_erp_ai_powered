'use strict';

/**
 * Products that are really bought together, from the bills. Counting pairs alone puts popular
 * products on top, because they are on many bills anyway. So each pair is compared with what
 * chance would give:
 *   lift = bills with both / bills expected if the two had nothing to do with each other
 * Pairs that are too rare or too close to chance to mean anything are left out.
 */

const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../../config/database');

const MIN_LIFT = 1.5;
const MIN_SIGMA = 4; // how far above chance, in standard deviations

/**
 * @param {string} businessId
 * @param {{ from: string, to: string, branchIds?: string[]|null, minBills?: number, minPart?: number }} options
 *   minPart: share of all bills a pair must reach, for reports over large shops
 * @returns {Promise<{ bills: number, pairs: object[] }>}
 */
async function findPairs(businessId, { from, to, branchIds = null, minBills = 5, minPart = 0 }) {
  const rows = await sequelize.query(
    `WITH lines AS MATERIALIZED (
       SELECT DISTINCT si.sales_uuid AS bill, si.product_uuid AS product
         FROM sales s
         JOIN sales_items si ON si.sales_uuid = s.uuid
         JOIN products p ON p.uuid = si.product_uuid AND p.deleted_at IS NULL
        WHERE s.business_id = :businessId AND s.status = 'completed' AND s.deleted_at IS NULL
          AND s.sold_at >= :from::DATE AND s.sold_at < :to::DATE + 1
          ${branchIds ? 'AND s.branch_id IN (:branchIds)' : ''}),
     bills AS (SELECT COUNT(DISTINCT bill)::FLOAT AS n FROM lines),
     single AS MATERIALIZED (SELECT product, COUNT(*)::FLOAT AS n FROM lines GROUP BY 1),
     pairs AS (
       SELECT a.product AS a, b.product AS b, COUNT(*)::FLOAT AS n
         FROM lines a JOIN lines b ON b.bill = a.bill AND a.product < b.product
        GROUP BY 1, 2 HAVING COUNT(*) >= :minBills),
     scored AS (
       SELECT x.a, x.b, x.n, sa.n AS bills_a, sb.n AS bills_b, t.n AS bills, sa.n * sb.n / t.n AS expected
         FROM pairs x JOIN single sa ON sa.product = x.a JOIN single sb ON sb.product = x.b CROSS JOIN bills t)
     SELECT s.a, s.b, pa.name AS name_a, pb.name AS name_b, s.n AS together, s.bills_a, s.bills_b, s.bills,
            s.n / s.expected AS lift
       FROM scored s JOIN products pa ON pa.uuid = s.a JOIN products pb ON pb.uuid = s.b
      WHERE s.n >= s.expected * :minLift AND s.n - s.expected >= :sigma * SQRT(s.expected) AND s.n >= s.bills * :minPart
      ORDER BY lift DESC`,
    {
      type: QueryTypes.SELECT,
      replacements: { businessId, from, to, branchIds, minBills, minPart, minLift: MIN_LIFT, sigma: MIN_SIGMA },
    },
  );
  return { bills: rows[0]?.bills || 0, pairs: rows };
}

module.exports = { findPairs };
