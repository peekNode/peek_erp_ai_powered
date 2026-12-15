const { LoyaltyPointsHistory, sequelize } = require('../../../models');

class LoyaltyPointsHistoryRepository {
  async create(payload, transaction) {
    return await LoyaltyPointsHistory.create(payload, { transaction });
  }

  async checkExists(historyCode) {
    if (!historyCode) return false;
    const history = await LoyaltyPointsHistory.findOne({
      where: { history_code: historyCode },
    });
    return !!history;
  }

  async findAllPaginated(customerUuid, { limit, offset, transaction_type, start_date, end_date }) {
    const where = { customer_uuid: customerUuid };

    if (transaction_type) where.transaction_type = transaction_type;

    if (start_date || end_date) {
      const Op = require('sequelize').Op;
      where.processed_at = {};
      if (start_date) where.processed_at[Op.gte] = new Date(start_date);
      if (end_date) where.processed_at[Op.lte] = new Date(end_date);
    }

    return await LoyaltyPointsHistory.findAndCountAll({
      where,
      limit,
      offset,
      order: [['processed_at', 'DESC']],
    });
  }
}

module.exports = new LoyaltyPointsHistoryRepository();
