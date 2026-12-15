const { CreditPayment } = require('../../../models');

class CreditPaymentRepository {
  async create(payload, transaction) {
    return await CreditPayment.create(payload, { transaction });
  }

  async findAllPaginated(businessId, { limit, offset, credit_uuid }) {
    const where = { business_id: businessId };

    if (credit_uuid) where.credit_uuid = credit_uuid;

    return await CreditPayment.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new CreditPaymentRepository();
