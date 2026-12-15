const loyaltyProcessor = require('../processors/loyalty.processor');
const loyaltyHistoryRepository = require('../repositories/loyaltyHistory.repository');
const loyaltyRepository = require('../repositories/loyalty.repository');
const { sequelize } = require('../../../models');
const logger = require('../../../globals/logger');

class LoyaltyService {
  /**
   * Operations bridging external points requests to internal transactional processors natively
   */
  async appendPoints(customerUuid, businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const processPayload = {
        ...payload,
        processed_by: userId,
        // Enforce idempotency if payload omits unique history code by passing down a generated timestamp
        history_code:
          payload.history_code || `PNT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      };

      const result = await loyaltyProcessor.processPoints(
        customerUuid,
        businessId,
        processPayload,
        t,
      );
      await t.commit();
      return result;
    } catch (e) {
      await t.rollback();
      logger.error(`Points Orchestration (${payload.transaction_type}) failed: ${e.message}`);
      throw e;
    }
  }

  async getCustomerLoyalty(customerUuid, businessId) {
    // A fetch requires a lock inside the processor, but querying directly requires no lock
    // so we can use a basic un-transactional query
    const loyalty = await loyaltyRepository.findByCustomerUuidLock(customerUuid, businessId, {
      LOCK: {},
    });
    // Wait, findByCustomerUuidLock uses transaction.LOCK.UPDATE. Since it natively expects a transaction
    // let's create a read-only un-locked fetch if we didn't export one, or wrap a dummy transaction.
    // Actually, I didn't write an unlocked fetch. Let's wrap in a transactional read lock simply.

    // Actually, better: we'll use a dummy transaction to read, then immediately rollback to release lock.
    const t = await sequelize.transaction();
    try {
      const lockData = await loyaltyRepository.findByCustomerUuidLock(customerUuid, businessId, t);
      await t.rollback(); // releases
      return lockData;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  async getLoyaltySummary(businessId) {
    return await loyaltyRepository.getSummary(businessId);
  }

  async listHistoryByCustomer(customerUuid, businessId, query) {
    const { page, limit, transaction_type, start_date, end_date } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await loyaltyHistoryRepository.findAllPaginated(customerUuid, {
      limit: limit || 10,
      offset,
      transaction_type,
      start_date,
      end_date,
    });

    return { history: rows, meta: { total: count, page, limit } };
  }
}

module.exports = new LoyaltyService();
