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

  /** Name and phone of a customer or supplier of this business */
  async findParty(businessId, partyType, partyUuid) {
    const table = { customer: 'customers', supplier: 'suppliers' }[partyType];
    if (!table) return null;
    const [row] = await sequelize.query(
      `SELECT name, phone FROM ${table} WHERE uuid = :uuid AND business_id = :businessId LIMIT 1`,
      { replacements: { uuid: partyUuid, businessId }, type: sequelize.QueryTypes.SELECT },
    );
    return row || null;
  }

  /**
   * Every credit of one party with its payments, oldest first. `bill_no` is the bill or purchase
   * the credit came from: the one for that party made within two minutes of the credit.
   */
  async findPartyCredits(businessId, partyType, partyUuid) {
    return await Credit.findAll({
      where: {
        business_id: businessId,
        connected_party_type: partyType,
        connected_party_uuid: partyUuid,
        ...branchScopeWhere(),
      },
      attributes: {
        include: [
          [
            literal(`CASE
              WHEN "Credit"."credit_type" = 'receivable' AND "Credit"."connected_party_type" = 'customer' THEN (
                SELECT s.sales_no FROM sales s
                WHERE s.customer_uuid = "Credit"."connected_party_uuid" AND s.payment_method = 'credit'
                  AND s.created_at BETWEEN "Credit"."created_at" - interval '2 minutes' AND "Credit"."created_at" + interval '2 minutes'
                ORDER BY abs(extract(epoch FROM s.created_at - "Credit"."created_at")) LIMIT 1)
              WHEN "Credit"."credit_type" = 'payable' AND "Credit"."connected_party_type" = 'supplier' THEN (
                SELECT p.purchase_no FROM purchases p
                WHERE p.supplier_uuid = "Credit"."connected_party_uuid"
                  AND p.created_at BETWEEN "Credit"."created_at" - interval '2 minutes' AND "Credit"."created_at" + interval '2 minutes'
                ORDER BY abs(extract(epoch FROM p.created_at - "Credit"."created_at")) LIMIT 1)
            END`),
            'bill_no',
          ],
        ],
      },
      include: [{ model: CreditPayment, as: 'payments', required: false }],
      order: [
        ['start_date', 'ASC'],
        ['created_at', 'ASC'],
      ],
    });
  }

  /**
   * The open credits of one party, locked for a payment, in the order they are paid off:
   * earliest due date first. `paid` = what is already paid on each.
   */
  async findOpenPartyCreditsLock(businessId, partyType, partyUuid, transaction) {
    return await Credit.findAll({
      where: {
        business_id: businessId,
        connected_party_type: partyType,
        connected_party_uuid: partyUuid,
        status: { [Op.ne]: 'settled' },
        ...branchScopeWhere(),
      },
      attributes: {
        include: [
          [
            literal(
              '(SELECT COALESCE(SUM(p.amount), 0) FROM credit_payments p WHERE p.credit_uuid = "Credit"."uuid")',
            ),
            'paid',
          ],
        ],
      },
      order: [
        ['due_date', 'ASC'],
        ['start_date', 'ASC'],
        ['created_at', 'ASC'],
      ],
      lock: { level: transaction.LOCK.UPDATE, of: Credit },
      transaction,
    });
  }

  async findAllPaginated(
    businessId,
    { limit, offset, status, credit_type, connected_party_type, connected_party_uuid, search },
  ) {
    const where = { business_id: businessId, ...branchScopeWhere() };
    if (connected_party_uuid) where.connected_party_uuid = connected_party_uuid;
    if (search) {
      // the customer's or supplier's name or phone
      const like = sequelize.escape(`%${String(search).replace(/[\\%_]/g, '\\$&')}%`);
      where[Op.and] = [
        literal(`"Credit"."connected_party_uuid" IN (
          SELECT uuid FROM customers WHERE business_id = ${sequelize.escape(businessId)} AND (name ILIKE ${like} OR phone ILIKE ${like})
          UNION SELECT uuid FROM suppliers WHERE business_id = ${sequelize.escape(businessId)} AND (name ILIKE ${like} OR phone ILIKE ${like}))`),
      ];
    }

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
