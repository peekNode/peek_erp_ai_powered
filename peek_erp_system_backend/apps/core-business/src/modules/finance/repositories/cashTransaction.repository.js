const { branchScopeWhere } = require('../../../utils/requestContext');
const { CashTransaction, sequelize } = require('../../../models');

class CashTransactionRepository {
  async create(payload, transaction) {
    return await CashTransaction.create(payload, { transaction });
  }

  async findAllPaginated(businessId, { limit, offset, transaction_type, connected_party_type }) {
    const where = { business_id: businessId, ...branchScopeWhere() };

    if (transaction_type) where.transaction_type = transaction_type;
    if (connected_party_type) where.connected_party_type = connected_party_type;

    return await CashTransaction.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }

  /** Total cash in and out, limited to the caller's branches. */
  async getTotals(businessId) {
    const where = { business_id: businessId, ...branchScopeWhere() };
    const [IN, OUT] = await Promise.all([
      CashTransaction.sum('amount', { where: { ...where, transaction_type: 'in' } }),
      CashTransaction.sum('amount', { where: { ...where, transaction_type: 'out' } }),
    ]);
    return { total_in: Number(IN) || 0, total_out: Number(OUT) || 0 };
  }

  // To secure "no negative balance", we natively aggregate cash during a given timeframe or overall.
  async getTotalCashBalance(businessId) {
    const IN = await CashTransaction.sum('amount', {
      where: { business_id: businessId, transaction_type: 'in' },
    });
    const OUT = await CashTransaction.sum('amount', {
      where: { business_id: businessId, transaction_type: 'out' },
    });

    return (IN || 0) - (OUT || 0);
  }
}

module.exports = new CashTransactionRepository();
