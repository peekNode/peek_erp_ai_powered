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
