const ApiError = require('../../../utils/ApiError');

/**
 * SalesProcessor
 *
 * Responsibilities:
 *  - Pure calculation of totals (gross, net, discounts)
 *  - Validation of item quantities BEFORE hitting the DB lock path
 *  - Points calculation for loyalty rewards
 *
 * This layer has NO side effects — it does not write to any repository.
 * All DB mutations happen inside the Orchestrator or Service.
 */
class SalesProcessor {
  /**
   * Compute all financial totals from the raw items payload.
   * Returns a structured summary used to build the Sales record.
   */
  computeTotals(items) {
    let grossAmount = 0;
    let totalDiscount = 0;

    for (const item of items) {
      const qty = parseFloat(item.quantity);
      const price = parseFloat(item.selling_price);
      const disc = parseFloat(item.discount_per_unit) || 0;

      if (qty <= 0) throw ApiError.badRequest(`Item quantity must be greater than zero.`);
      if (price <= 0) throw ApiError.badRequest(`Selling price must be greater than zero.`);

      grossAmount += qty * price;
      totalDiscount += disc * qty;
    }

    const totalAmount = grossAmount - totalDiscount;
    return { grossAmount, totalDiscount, totalAmount };
  }

  /**
   * The lowest price per unit (after discount) a line may be sold at.
   *  - nobody sells below the cost (buying) price
   *  - the owner may go down to the cost price
   *  - others: at most `staffPct` % of the profit (list price − cost) off, and not under the
   *    batch's minimum price; with discounts switched off, the list price
   * e.g. list 1000, cost 800: profit 200, staff at 5 % may give 10 (down to 990), the owner 200.
   */
  lowestPrice({ listPrice, cost, minPrice, isOwner, allowDiscounts, staffPct }) {
    const c = Math.max(0, Number(cost) || 0);
    if (isOwner) return { floor: c, reason: 'cost' };
    const list = Math.max(0, Number(listPrice) || 0);
    const profit = Math.max(0, list - c);
    const share = Math.min(100, Math.max(0, Number(staffPct) || 0)) / 100;
    const byPct = allowDiscounts ? Math.round((list - profit * share) * 100) / 100 : list;
    const candidates = [
      { floor: c, reason: 'cost' },
      { floor: Math.max(0, Number(minPrice) || 0), reason: 'minimum' },
      { floor: byPct, reason: 'staff' },
    ];
    return candidates.reduce((a, b) => (b.floor > a.floor ? b : a));
  }

  /**
   * Refuses a bill with a line priced under what the cashier may give (see lowestPrice).
   * lines: { name, listPrice, cost, minPrice, sellingPrice, discount }
   */
  checkPrices(lines, { isOwner, allowDiscounts, staffPct }) {
    const money = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const l of lines) {
      const net = Math.round((Number(l.sellingPrice) - (Number(l.discount) || 0)) * 100) / 100;
      const { floor, reason } = this.lowestPrice({ ...l, isOwner, allowDiscounts, staffPct });
      if (net + 0.004 < floor) {
        const name = l.name || 'An item';
        if (reason === 'cost') {
          throw ApiError.badRequest(
            isOwner
              ? `${name}: ${money(net)} is below the cost price (${money(floor)}). Nobody can sell below cost.`
              : `${name}: this price is below what the item cost. Ask the owner.`,
            'BELOW_COST',
          );
        }
        throw ApiError.badRequest(
          `${name}: the lowest price you can give is ${money(floor)}. Ask the owner for a bigger discount.`,
          'DISCOUNT_LIMIT',
        );
      }
    }
  }

  /**
   * Loyalty points earning calculation.
   * Convention: 1 point for every 1000 units of currency paid (floor).
   */
  calculateEarnedPoints(totalAmount) {
    return Math.floor(totalAmount / 1000);
  }

  /**
   * Validate that the redemption request won't exceed what the customer holds.
   * The actual balance check with a FOR UPDATE lock is done in LoyaltyProcessor —
   * this is a soft pre-check to fail fast before entering the transaction.
   */
  validateRedemption(redeemedPoints, currentBalance) {
    if (redeemedPoints > currentBalance) {
      throw ApiError.badRequest(
        `Insufficient loyalty points. Requested: ${redeemedPoints}, Available: ${currentBalance}`,
      );
    }
  }

  /**
   * Validate return items do not exceed the originally purchased quantities.
   * returnItems: { product_id, quantity }[]
   * originalItems: SalesItem records from the parent Sale
   */
  validateReturnQuantities(returnItems, originalItems) {
    const originalQtyMap = {};
    for (const item of originalItems) {
      // SalesItem uses stock_uuid as the product reference
      originalQtyMap[item.stock_uuid] =
        (originalQtyMap[item.stock_uuid] || 0) + parseFloat(item.quantity);
    }

    for (const ri of returnItems) {
      const available = originalQtyMap[ri.product_id] || 0;
      if (parseFloat(ri.quantity) > available) {
        throw ApiError.badRequest(
          `Return quantity (${ri.quantity}) for product ${ri.product_id} exceeds original sale quantity (${available}).`,
        );
      }
    }
  }
}

module.exports = new SalesProcessor();
