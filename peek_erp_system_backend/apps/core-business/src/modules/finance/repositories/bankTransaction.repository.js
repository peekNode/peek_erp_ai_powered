const { branchScopeWhere } = require('../../../utils/requestContext');
const { BankTransaction, sequelize } = require('../../../models');

class BankTransactionRepository {
  async create(payload, transaction) {
    return await BankTransaction.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await BankTransaction.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, transactionCode) {
    return await BankTransaction.findOne({
      where: { business_id: businessId, transaction_code: transactionCode },
      paranoid: false, // deleted rows keep their number
    });
  }

  async findAllPaginated(businessId, { limit, offset, bank_uuid, transaction_type }) {
    const where = { business_id: businessId, ...branchScopeWhere() };

    if (bank_uuid) where.bank_uuid = bank_uuid;
    if (transaction_type) where.transaction_type = transaction_type;

    return await BankTransaction.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new BankTransactionRepository();
