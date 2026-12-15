const { LoyaltyPoints } = require('../../../models');

class LoyaltyRepository {
  async create(payload, transaction) {
    return await LoyaltyPoints.create(payload, { transaction });
  }

  async findByCustomerUuidLock(customerUuid, businessId, transaction) {
    return await LoyaltyPoints.findOne({
      where: { customer_uuid: customerUuid, business_id: businessId },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  async updateTotals(uuid, pointsBalance, redeemedPoints, transaction) {
    return await LoyaltyPoints.update(
      { points_balance: pointsBalance, redeemed_points: redeemedPoints },
      { where: { uuid }, transaction },
    );
  }

  async getSummary(businessId) {
    // Readonly aggregation of all systemic loyalty inside business domain
    const totalEarned = await LoyaltyPoints.sum('points_balance', {
      where: { business_id: businessId },
    });
    const totalRedeemed = await LoyaltyPoints.sum('redeemed_points', {
      where: { business_id: businessId },
    });
    return {
      total_earned: totalEarned || 0,
      total_redeemed: totalRedeemed || 0,
    };
  }
}

module.exports = new LoyaltyRepository();
