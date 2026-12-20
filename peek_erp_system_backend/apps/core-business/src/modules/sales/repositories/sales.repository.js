const { branchScopeWhere } = require('../../../utils/requestContext');
const {
  Sales,
  SalesItem,
  NonStockSaleItem,
  Customer,
  Product,
  CurrentStock,
} = require('../../../models');
const { Op } = require('sequelize');

// ─── SalesItem include ────────────────────────────────────────────────────────
// Two-path product resolution:
//   1. product (via product_uuid on SalesItem) — populated for new records after DB sync
//   2. stock → product  (via CurrentStock.product_uuid) — fallback for older records
//      that were created before product_uuid was added to sales_items.
// The frontend merges both: item.product?.name ?? item.stock?.product?.name ?? item.stock_uuid
const ITEMS_INCLUDE = [
  {
    model: SalesItem,
    as: 'items',
    include: [
      {
        model: Product,
        as: 'product',
        attributes: [
          'uuid',
          'name',
          'sku',
          'barcode',
          'unit',
          'is_expiry_enabled',
          'is_warranty_enabled',
        ],
        required: false,
      },
      {
        model: CurrentStock,
        as: 'stock',
        attributes: ['uuid', 'product_uuid'],
        required: false,
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['uuid', 'name', 'sku', 'unit'],
            required: false,
          },
        ],
      },
    ],
  },
];

const NON_STOCK_ITEMS_INCLUDE = [
  {
    model: NonStockSaleItem,
    as: 'nonStockItems',
  },
];

const CUSTOMER_INCLUDE = [
  {
    model: Customer,
    as: 'customer',
    attributes: ['uuid', 'name', 'phone', 'email', 'customer_code'],
    required: false,
  },
];

class SalesRepository {
  // ── Code generator support ──────────────────────────────────────────────────

  async countAllForBusiness(businessId) {
    return await Sales.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findByBusinessAndCode(businessId, code) {
    return await Sales.findOne({
      where: { business_id: businessId, sales_no: code },
      paranoid: false,
    });
  }

  // ── CRUD ────────────────────────────────────────────────────────────────────

  async createWithItems(salesData, itemsData, nonStockItemsData, transaction) {
    const sale = await Sales.create(salesData, { transaction });

    if (itemsData && itemsData.length > 0) {
      const items = itemsData.map((item) => ({
        ...item,
        sales_uuid: sale.uuid,
      }));
      await SalesItem.bulkCreate(items, { transaction });
    }

    if (nonStockItemsData && nonStockItemsData.length > 0) {
      const items = nonStockItemsData.map((item) => ({
        ...item,
        sales_uuid: sale.uuid,
      }));
      await NonStockSaleItem.bulkCreate(items, { transaction });
    }

    return sale;
  }

  /** Replace all items of a draft (used when re-editing a draft). */
  async replaceItems(saleUuid, itemsData, nonStockItemsData, transaction) {
    await SalesItem.destroy({ where: { sales_uuid: saleUuid }, transaction });
    await NonStockSaleItem.destroy({ where: { sales_uuid: saleUuid }, transaction });

    if (itemsData && itemsData.length > 0) {
      const items = itemsData.map((item) => ({
        ...item,
        sales_uuid: saleUuid,
      }));
      await SalesItem.bulkCreate(items, { transaction });
    }

    if (nonStockItemsData && nonStockItemsData.length > 0) {
      const items = nonStockItemsData.map((item) => ({
        ...item,
        sales_uuid: saleUuid,
      }));
      await NonStockSaleItem.bulkCreate(items, { transaction });
    }
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await Sales.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      include: [...CUSTOMER_INCLUDE, ...ITEMS_INCLUDE, ...NON_STOCK_ITEMS_INCLUDE],
    });
  }

  async findByUuidAndBusinessLock(uuid, businessId, transaction) {
    const sale = await Sales.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      lock: { level: transaction.LOCK.UPDATE, of: Sales },
      transaction,
    });

    if (sale) {
      sale.items = await SalesItem.findAll({
        where: { sales_uuid: sale.uuid },
        include: [
          {
            model: Product,
            as: 'product',
            attributes: ['uuid', 'name', 'sku', 'unit'],
            required: false,
          },
          {
            model: CurrentStock,
            as: 'stock',
            attributes: ['uuid', 'product_uuid'],
            required: false,
            include: [
              {
                model: Product,
                as: 'product',
                attributes: ['uuid', 'name', 'sku', 'unit'],
                required: false,
              },
            ],
          },
        ],
        transaction,
      });

      sale.nonStockItems = await NonStockSaleItem.findAll({
        where: { sales_uuid: sale.uuid },
        transaction,
        paranoid: false,
      });
    }

    return sale;
  }

  async updateStatus(uuid, status, transaction) {
    return await Sales.update({ status }, { where: { uuid }, transaction });
  }

  async updatePaidNow(uuid, paid_now, transaction) {
    return await Sales.update({ paid_now }, { where: { uuid }, transaction });
  }

  async updatePaymentMethod(uuid, payment_method, transaction) {
    return await Sales.update({ payment_method }, { where: { uuid }, transaction });
  }

  // ── Checkout queue ──────────────────────────────────────────────────────────

  /** All completed/partially_returned sales that still need checkout, ordered oldest-first. */
  async findCheckoutQueue(businessId, branchId) {
    const where = {
      business_id: businessId,
      checkout_status: 'pending',
      status: { [Op.in]: ['completed', 'partially_returned'] },
    };
    if (branchId) where.branch_id = branchId;

    return await Sales.findAll({
      where,
      order: [['sold_at', 'ASC']],
      include: [...CUSTOMER_INCLUDE, ...ITEMS_INCLUDE, ...NON_STOCK_ITEMS_INCLUDE],
    });
  }

  /** Mark a sale as checked out. */
  async markCheckedOut(uuid, userId, transaction) {
    return await Sales.update(
      { checkout_status: 'checked_out', checkout_by: userId, checkout_at: new Date() },
      { where: { uuid }, transaction },
    );
  }

  async findAllPaginated(
    businessId,
    { limit, offset, customer_uuid, status, start_date, end_date },
  ) {
    const where = { business_id: businessId, ...branchScopeWhere() };

    if (customer_uuid) where.customer_uuid = customer_uuid;
    if (status) where.status = status;

    if (start_date || end_date) {
      where.sold_at = {};
      if (start_date) where.sold_at[Op.gte] = start_date;
      if (end_date) where.sold_at[Op.lte] = end_date;
    }

    return await Sales.findAndCountAll({
      where,
      limit,
      offset,
      order: [['sold_at', 'DESC']],
      include: [...CUSTOMER_INCLUDE, ...ITEMS_INCLUDE, ...NON_STOCK_ITEMS_INCLUDE],
      distinct: true,
    });
  }
}

module.exports = new SalesRepository();
