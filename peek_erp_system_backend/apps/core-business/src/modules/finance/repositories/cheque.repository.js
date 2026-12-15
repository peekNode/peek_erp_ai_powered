const { branchScopeWhere } = require('../../../utils/requestContext');
const { Cheque, Bank, sequelize } = require('../../../models');

class ChequeRepository {
  async create(payload, transaction) {
    return await Cheque.create(payload, { transaction });
  }

  async findByUuidAndBusinessLock(uuid, businessId, transaction) {
    return await Cheque.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  async updateStatus(uuid, status, transaction) {
    return await Cheque.update({ status }, { where: { uuid }, transaction });
  }

  /** Count and value per status over every cheque the caller may see. */
  async summary(businessId) {
    const rows = await Cheque.findAll({
      where: { business_id: businessId, ...branchScopeWhere() },
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('uuid')), 'count'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'amount'],
      ],
      group: ['status'],
      raw: true,
    });
    return Object.fromEntries(
      rows.map((r) => [r.status, { count: Number(r.count), amount: Number(r.amount) || 0 }]),
    );
  }

  async findAllPaginated(businessId, { limit, offset, status, bank_uuid, issued_date }) {
    const where = { business_id: businessId, ...branchScopeWhere() };

    if (status) where.status = status;
    if (bank_uuid) where.bank_uuid = bank_uuid;
    if (issued_date) where.issued_date = issued_date;

    return await Cheque.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where,
      include: [
        {
          model: Bank,
          as: 'bank',
          attributes: ['uuid', 'bank_name', 'account_number'],
          required: false,
        },
      ],
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new ChequeRepository();
