const { branchScopeWhere } = require('../../../utils/requestContext');
const {
  InstallmentContract,
  InstallmentPayment,
  InstallmentPlan,
  Customer,
  Product,
} = require('../../../models');
const { Op, literal } = require('sequelize');

const CONTRACT_INCLUDE = [
  {
    model: InstallmentPayment,
    as: 'payments',
    order: [['payment_number', 'ASC']],
  },
  {
    model: Customer,
    as: 'customer',
    attributes: ['uuid', 'name', 'phone', 'badge'],
    required: false,
  },
  { model: Product, as: 'product', attributes: ['uuid', 'name', 'sku', 'unit'], required: false },
  { model: InstallmentPlan, as: 'plan', attributes: ['uuid', 'plan_code'], required: false },
];

class InstallmentContractRepository {
  async create(payload, transaction) {
    return await InstallmentContract.create(payload, { transaction });
  }

  async findByUuid(uuid, businessId) {
    return await InstallmentContract.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      include: CONTRACT_INCLUDE,
    });
  }

  async findByUuidLock(uuid, businessId, transaction) {
    return await InstallmentContract.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  /** Contract counts per status over every contract the caller may see. */
  async countByStatus(businessId) {
    const rows = await InstallmentContract.count({
      where: { business_id: businessId, ...branchScopeWhere() },
      group: ['status'],
    });
    const summary = { total: 0, active: 0, completed: 0, defaulted: 0, cancelled: 0 };
    rows.forEach(({ status, count }) => {
      summary[status] = Number(count);
      summary.total += Number(count);
    });
    return summary;
  }

  async findAllPaginated(businessId, { limit, offset, status, customer_uuid, search }) {
    const where = { business_id: businessId, ...branchScopeWhere() };
    if (search) {
      const like = { [Op.iLike]: `%${search}%` };
      where[Op.or] = [
        { contract_code: like },
        { '$customer.name$': like },
        { '$product.name$': like },
      ];
    }
    if (status) where.status = status;
    if (customer_uuid) where.customer_uuid = customer_uuid;

    return await InstallmentContract.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where,
      include: [
        {
          model: Customer,
          as: 'customer',
          attributes: ['uuid', 'name', 'phone', 'badge'],
          required: false,
        },
        {
          model: Product,
          as: 'product',
          attributes: ['uuid', 'name', 'sku', 'unit'],
          required: false,
        },
        {
          model: InstallmentPayment,
          as: 'payments',
          attributes: [
            'uuid', 'payment_number', 'due_date', 'amount', 'status', 'paid_at', 'paid_amount', 'interest_upto',
            'arrears_interest', 'arrears_interest_paid', 'arrears_tax', 'arrears_tax_paid',
          ],
          separate: true, // keeps limit/offset on contracts while filtering on joined names
        },
      ],
      subQuery: false,
      limit,
      offset,
      // running contracts first
      order: [
        [literal(`CASE WHEN "InstallmentContract"."status" = 'active' THEN 0 ELSE 1 END`), 'ASC'],
        ['created_at', 'DESC'],
      ],
    });
  }

  async updateStatus(uuid, status, transaction) {
    return await InstallmentContract.update({ status }, { where: { uuid }, transaction });
  }

  async incrementPaidInstallments(uuid, by, transaction) {
    return await InstallmentContract.increment('paid_installments', {
      by,
      where: { uuid },
      transaction,
    });
  }

  async countAllForBusiness(businessId) {
    return await InstallmentContract.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, code) {
    return await InstallmentContract.findOne({
      where: { business_id: businessId, contract_code: code },
    });
  }
}

module.exports = new InstallmentContractRepository();
