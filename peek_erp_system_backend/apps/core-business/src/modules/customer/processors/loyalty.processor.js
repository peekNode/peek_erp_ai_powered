const loyaltyRepository = require('../repositories/loyalty.repository');
const loyaltyHistoryRepository = require('../repositories/loyaltyHistory.repository');
const customerRepository = require('../repositories/customer.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

/**
 * Badge tier thresholds (based on lifetime earned points = balance + redeemed).
 * Ordered highest → lowest so the first match wins.
 */
const BADGE_TIERS = [
  { min: 1000, badge: 'diamond' },
  { min: 500, badge: 'platinum' },
  { min: 250, badge: 'gold' },
  { min: 100, badge: 'bronze' },
  { min: 20, badge: 'silver' },
];

function resolveBadge(lifetimePoints) {
  for (const tier of BADGE_TIERS) {
    if (lifetimePoints >= tier.min) return tier.badge;
  }
  return null;
}

class LoyaltyProcessor {
  /**
   * Automates the transactional math logic guaranteeing Loyalty balance NEVER drops below 0
   * while logging an immutable tracing path.
   */
  async processPoints(customerUuid, businessId, payload, transaction) {
    if (!transaction) throw ApiError.internal('LoyaltyProcessor requires a transaction.');

    const { points, transaction_type, reason, processed_by, history_code } = payload;
    const pointsNum = parseInt(points, 10);

    if (isNaN(pointsNum) || pointsNum <= 0) {
      throw ApiError.badRequest('Loyalty points must be a strictly positive integer.');
    }

    // 0. Idempotency Check
    if (history_code) {
      const exists = await loyaltyHistoryRepository.checkExists(history_code);
      if (exists) {
        logger.warn(`Idempotency trigger: Duplicate history_code ${history_code} detected.`);
        throw ApiError.badRequest('Duplicate transaction identifier (history_code) was provided.');
      }
    }

    // 1. Lock the Loyalty Object safely
    const loyalty = await loyaltyRepository.findByCustomerUuidLock(
      customerUuid,
      businessId,
      transaction,
    );
    if (!loyalty) {
      throw ApiError.notFound('Loyalty account not found for this customer.');
    }

    // 2. Derive Logic Path
    let newBalance = parseInt(loyalty.points_balance, 10);
    let newRedeemed = parseInt(loyalty.redeemed_points, 10);

    if (transaction_type === 'earn') {
      newBalance += pointsNum;
    } else if (transaction_type === 'redeem') {
      newBalance -= pointsNum;
      newRedeemed += pointsNum;
    } else {
      throw ApiError.badRequest(`Unknown Loyalty transaction mode: ${transaction_type}`);
    }

    // 3. Prevent Negative
    if (newBalance < 0) {
      throw ApiError.badRequest(
        `Insufficient loyalty points to redeem. Current balance is ${loyalty.points_balance}.`,
      );
    }

    // 4. Update the locked row sequentially
    await loyaltyRepository.updateTotals(loyalty.uuid, newBalance, newRedeemed, transaction);

    // 4b. Recompute badge from lifetime earned points (balance + redeemed)
    const lifetimePoints = newBalance + newRedeemed;
    const newBadge = resolveBadge(lifetimePoints);
    if (newBadge) {
      await customerRepository.updateBadge(customerUuid, newBadge, transaction);
      logger.info(
        `LoyaltyProcessor: Customer ${customerUuid} badge updated to '${newBadge}' (lifetime pts: ${lifetimePoints}).`,
      );
    }

    // 5. Build Immutable Audit Step
    const historyPayload = {
      history_code,
      loyalty_uuid: loyalty.uuid,
      customer_uuid: customerUuid,
      transaction_type,
      points: pointsNum,
      reason,
      processed_by,
      processed_at: new Date(),
    };

    const historyLog = await loyaltyHistoryRepository.create(historyPayload, transaction);

    logger.info(
      `LoyaltyProcessor: Customer ${customerUuid} processed ${transaction_type} of ${pointsNum} points.`,
    );

    return historyLog;
  }
}

module.exports = new LoyaltyProcessor();
