const { branchScopeWhere } = require('../../../utils/requestContext');
const { Credit, CreditPayment, sequelize } = require('../../../models');
const { Op, literal } = require('sequelize');

class CreditRepository {
  async create(payload, transaction) {
    return await Credit.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await Credit.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, creditCode) {
    return await Credit.findOne({
      where: { business_id: businessId, credit_code: creditCode },
      paranoid: false, // deleted rows keep their number
    });
  }

  async findByUuidAndBusinessLock(uuid, businessId, transaction) {
    // Lock only the parent Credit row — PostgreSQL forbids FOR UPDATE on the
    // nullable side of an outer join (hasMany), so payments are fetched separately.
    const credit = await Credit.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      lock: { level: transaction.LOCK.UPDATE, of: Credit },
      transaction,
    });

    if (!credit) return null;

    const payments = await CreditPayment.findAll({
      where: { credit_uuid: uuid },
      transaction,
    });

    credit.payments = payments;
    return credit;
  }

  async updateStatus(uuid, status, transaction) {
    return await Credit.update({ status }, { where: { uuid }, transaction });
  }

  /** What is still owed (amount less payments) over every open credit the caller may see. */
  async summary(businessId) {
    const paid =
      '(SELECT COALESCE(SUM(p.amount), 0) FROM credit_payments p WHERE p.credit_uuid = "Credit"."uuid")';
    const [open] = await Credit.findAll({
      where: { business_id: businessId, status: { [Op.ne]: 'settled' }, ...branchScopeWhere() },
      attributes: [
        [sequelize.literal('COUNT(*)'), 'count'],
        [sequelize.literal(`SUM("Credit"."amount" - ${paid})`), 'outstanding'],
        [
          sequelize.literal(
            `SUM("Credit"."amount" - ${paid}) FILTER (WHERE credit_type = 'receivable')`,
          ),
          'receivable',
        ],
        [
          sequelize.literal(
            `SUM("Credit"."amount" - ${paid}) FILTER (WHERE credit_type = 'payable')`,
          ),
          'payable',
        ],
        [sequelize.literal('COUNT(*) FILTER (WHERE due_date < CURRENT_DATE)'), 'overdue_count'],
        [
          sequelize.literal(`SUM("Credit"."amount" - ${paid}) FILTER (WHERE due_date < CURRENT_DATE)`),
          'overdue',
        ],
      ],
      raw: true,
    });
    return Object.fromEntries(Object.entries(open).map(([k, v]) => [k, Number(v) || 0]));
  }

  async findAllPaginated(businessId, { limit, offset, status, credit_type, connected_party_type }) {
    const where = { business_id: businessId, ...branchScopeWhere() };

    if (status) where.status = status;
    if (credit_type) where.credit_type = credit_type;
    if (connected_party_type) where.connected_party_type = connected_party_type;

    return await Credit.findAndCountAll({
      where,
      // who the credit is with, by name: customers and suppliers live in this database
      attributes: {
        include: ['name', 'phone'].map((col) => [
          literal(`CASE "Credit"."connected_party_type"
            WHEN 'customer' THEN (SELECT c.${col} FROM customers c WHERE c.uuid = "Credit"."connected_party_uuid")
            WHEN 'supplier' THEN (SELECT s.${col} FROM suppliers s WHERE s.uuid = "Credit"."connected_party_uuid")
          END`),
          `party_${col}`,
        ]),
      },
      include: [{ model: CreditPayment, as: 'payments', required: false }],
      limit,
      offset,
      // what is still open comes first, the earliest due date on top; then the settled ones
      order: [
        [literal(`CASE WHEN "Credit"."status" = 'settled' THEN 1 ELSE 0 END`), 'ASC'],
        [literal(`CASE WHEN "Credit"."status" <> 'settled' THEN "Credit"."due_date" END`), 'ASC'],
        ['created_at', 'DESC'],
      ],
      distinct: true,
    });
  }
}

module.exports = new CreditRepository();
