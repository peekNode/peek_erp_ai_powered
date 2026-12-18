const { Op } = require('sequelize');
const { Bank } = require('../../../models');
const { currentBranchScope } = require('../../../utils/requestContext');

class BankRepository {
  async create(payload, transaction) {
    return await Bank.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await Bank.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, bankCode) {
    return await Bank.findOne({
      where: { business_id: businessId, bank_code: bankCode },
      paranoid: false, // deleted rows keep their number
    });
  }

  async findByUuidAndBusinessLock(uuid, businessId, transaction) {
    return await Bank.findOne({
      where: { uuid, business_id: businessId, is_active: true },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await Bank.findOne({
      where: { uuid, business_id: businessId },
    });
  }

  async updateBalance(uuid, newBalance, transaction) {
    return await Bank.update({ current_balance: newBalance }, { where: { uuid }, transaction });
  }

  async updateStatus(uuid, isActive) {
    return await Bank.update({ is_active: isActive }, { where: { uuid } });
  }

  async findAllPaginated(businessId, { limit, offset, account_type, is_active }) {
    const where = { business_id: businessId };
    // Branch staff see the accounts of their branches and those of the whole business
    const scope = currentBranchScope();
    if (scope) where[Op.or] = [{ branch_id: { [Op.in]: scope } }, { branch_id: null }];

    if (account_type) where.account_type = account_type;
    if (is_active !== undefined) where.is_active = is_active;

    return await Bank.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new BankRepository();
