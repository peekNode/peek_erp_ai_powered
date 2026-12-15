const { branchScopeWhere } = require('../../../utils/requestContext');
const { Purchase, PurchaseItem, Product, Supplier } = require('../../../models');
const { Op } = require('sequelize');
const { encodePriceCode } = require('../../../utils/priceCode');

class PurchaseRepository {
  async createWithItems(purchaseData, itemsData, transaction) {
    const purchase = await Purchase.create(purchaseData, { transaction });

    if (itemsData && itemsData.length > 0) {
      const items = itemsData.map((item) => ({
        purchase_uuid: purchase.uuid,
        stock_uuid: item.stock_uuid,
        quantity: item.quantity,
        purchase_price: item.purchase_price,
        // Auto-encode the purchase price; prefer an explicit code if the caller provides one.
        price_code: item.price_code || encodePriceCode(item.purchase_price),
        selling_price: item.selling_price || 0,
        min_price: item.min_price || 0,
        last_price: item.last_price || 0,
        discount_per_item: item.discount_per_item || 0,
        expiry_date: item.expiry_date || null,
        purchase_item_code: item.purchase_item_code || null,
      }));
      await PurchaseItem.bulkCreate(items, { transaction });
    }

    return purchase;
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await Purchase.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      include: [
        {
          model: PurchaseItem,
          as: 'items',
          include: [{ model: Product, as: 'product' }],
        },
        { model: Supplier, as: 'supplier' },
      ],
    });
  }

  async findByUuidLock(uuid, businessId, transaction) {
    // Lock only the Purchase row — PostgreSQL forbids FOR UPDATE on the nullable
    // side of an outer join, so we fetch items in a separate query.
    const purchase = await Purchase.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      lock: { level: transaction.LOCK.UPDATE, of: Purchase },
      transaction,
    });
    if (purchase) {
      const items = await PurchaseItem.findAll({
        where: { purchase_uuid: purchase.uuid },
        transaction,
      });
      purchase.items = items;
    }
    return purchase;
  }

  async findByBusinessAndCode(businessId, purchaseNo) {
    return await Purchase.findOne({
      where: { business_id: businessId, purchase_no: purchaseNo },
      paranoid: false,
    });
  }

  async countAllForBusiness(businessId) {
    return await Purchase.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async updateStatus(uuid, status, transaction) {
    return await Purchase.update({ status }, { where: { uuid }, transaction });
  }

  /** Order counts and received spend over every purchase the caller may see. */
  async summary(businessId) {
    const where = { business_id: businessId, ...branchScopeWhere() };
    const [rows, spend] = await Promise.all([
      Purchase.count({ where, group: ['status'] }),
      Purchase.sum('total_amount', {
        where: { ...where, status: { [Op.in]: ['received', 'partially_returned'] } },
      }),
    ]);
    const by = Object.fromEntries(rows.map((r) => [r.status, Number(r.count)]));
    return {
      total: Object.values(by).reduce((a, b) => a + b, 0),
      draft: by.draft || 0,
      ordered: by.ordered || 0,
      received: by.received || 0,
      total_spend: Number(spend) || 0,
    };
  }

  async findAllPaginated(
    businessId,
    { limit, offset, supplier_uuid, status, start_date, end_date, search },
  ) {
    const where = { business_id: businessId, ...branchScopeWhere() };

    if (search) {
      const like = { [Op.iLike]: `%${search}%` };
      where[Op.or] = [{ purchase_no: like }, { '$supplier.name$': like }];
    }

    if (supplier_uuid) where.supplier_uuid = supplier_uuid;
    if (status) where.status = status;

    if (start_date || end_date) {
      where.created_at = {};
      if (start_date) where.created_at[Op.gte] = start_date;
      if (end_date) where.created_at[Op.lte] = end_date;
    }

    return await Purchase.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where,
      include: [
        // separate: keeps limit/offset on purchases while filtering on the supplier name
        { model: PurchaseItem, as: 'items', separate: true },
        { model: Supplier, as: 'supplier', attributes: ['uuid', 'name', 'phone', 'email'] },
      ],
      subQuery: false,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new PurchaseRepository();
