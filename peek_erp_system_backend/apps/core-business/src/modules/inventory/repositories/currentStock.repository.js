const { CurrentStock, Product, Category, sequelize } = require('../../../models');
const { Op } = require('sequelize');

class CurrentStockRepository {
  /**
   * Lock a specific batch by its UUID directly — used when stock_uuid is known (preferred path).
   */
  async findBatchByUuidAndLock(uuid, transaction) {
    return await CurrentStock.findOne({
      where: { uuid },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
  }

  /**
   * Used exclusively by StockProcessor to find a batch and lock it for atomicity.
   */
  async findBatchAndLock(payload, transaction) {
    const { business_id, branch_id, product_uuid, purchase_price, expiry_date } = payload;

    const where = {
      business_id,
      branch_id,
      product_uuid,
      purchase_price: purchase_price || 0.0,
    };

    if (expiry_date) {
      where.expiry_date = expiry_date;
    } else {
      where.expiry_date = { [Op.is]: null };
    }

    return await CurrentStock.findOne({
      where,
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
  }

  /**
   * Create a new batch, generally triggered by IN movements when no batch exists.
   */
  async createBatch(payload, transaction) {
    return await CurrentStock.create(payload, { transaction });
  }

  /**
   * Update quantity.
   */
  async updateQuantity(uuid, newQuantity, transaction) {
    return await CurrentStock.update(
      { available_quantity: newQuantity },
      { where: { uuid }, transaction },
    );
  }

  async clearExpiryAction(uuid, transaction) {
    return await CurrentStock.update(
      { expiry_action: null, expiry_action_note: null, expiry_action_at: null, expiry_action_by: null },
      { where: { uuid }, transaction },
    );
  }

  /**
   * Hard or soft delete a batch when quantity hits 0.
   */
  async deleteBatch(uuid, transaction) {
    return await CurrentStock.destroy({
      where: { uuid },
      transaction, // since paranoid is not explicitly true in model, this acts as hard delete or soft if enabled globally. We assume hard delete for now to represent batch cleanup based on requirements.
    });
  }

  /**
   * Low stock is judged per product and branch (all its batches together) against the
   * product's own threshold; a single nearly-empty batch is not a shortage.
   */
  async summary(businessId, { branch_id, branch_ids } = {}) {
    const [row] = await sequelize.query(
      `SELECT COUNT(*) FILTER (WHERE qty <= threshold)::INT AS low_stock,
              COUNT(*) FILTER (WHERE qty <= 0)::INT         AS out_of_stock,
              COALESCE(SUM(value), 0)                       AS stock_value
         FROM (
           SELECT SUM(cs.available_quantity)                    AS qty,
                  SUM(cs.available_quantity * cs.selling_price) AS value,
                  COALESCE(MAX(p.low_stock_threshold), 10)      AS threshold
             FROM current_stocks cs
             JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
            WHERE cs.business_id = :businessId
              ${branch_id ? 'AND cs.branch_id = :branch_id' : ''}
              ${branch_ids ? 'AND cs.branch_id IN (:branch_ids)' : ''}
            GROUP BY cs.product_uuid, cs.branch_id
         ) t`,
      {
        type: sequelize.QueryTypes.SELECT,
        replacements: { businessId, branch_id, branch_ids },
      },
    );
    return { ...row, stock_value: Number(row.stock_value) };
  }

  /**
   * Public Read queries — includes Product and Category associations.
   * Supports full-text search on product name/sku/barcode/code via the `search` param.
   */
  async findAllPaginated(
    businessId,
    { limit, offset, product_uuid, branch_id, low_stock, search },
  ) {
    const whereClause = { business_id: businessId };

    if (product_uuid) whereClause.product_uuid = product_uuid;
    if (branch_id) whereClause.branch_id = branch_id;

    if (low_stock) {
      // Batches of the products that are low in their branch (same rule as summary())
      whereClause.available_quantity = { [Op.gt]: 0 };
      whereClause[Op.and] = sequelize.literal(`("CurrentStock"."product_uuid", "CurrentStock"."branch_id") IN (
        SELECT cs.product_uuid, cs.branch_id
          FROM current_stocks cs
          JOIN products p ON p.uuid = cs.product_uuid AND p.deleted_at IS NULL
         WHERE cs.business_id = "CurrentStock"."business_id"
         GROUP BY cs.product_uuid, cs.branch_id
        HAVING SUM(cs.available_quantity) <= COALESCE(MAX(p.low_stock_threshold), 10))`);
    } else {
      whereClause.available_quantity = { [Op.gt]: 0 };
    }

    const hasSearch = !!(search && search.trim());

    const productWhere = {};
    if (hasSearch) {
      productWhere[Op.or] = [
        { name: { [Op.iLike]: `%${search.trim()}%` } },
        { sku: { [Op.iLike]: `%${search.trim()}%` } },
        { product_code: { [Op.iLike]: `%${search.trim()}%` } },
        { barcode: { [Op.iLike]: `%${search.trim()}%` } },
      ];
    }

    return await CurrentStock.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where: whereClause,
      limit,
      offset,
      // Stock is one row per batch. For a search (POS lookup) group a product's
      // batches together and list them earliest-expiry first; ordering by
      // updated_at let a few recently-sold products' batches fill the whole page.
      order: hasSearch
        ? [
            [{ model: Product, as: 'product' }, 'name', 'ASC'],
            ['expiry_date', 'ASC NULLS LAST'],
            ['created_at', 'ASC'],
          ]
        : [['updated_at', 'DESC']],
      include: [
        {
          model: Product,
          as: 'product',
          attributes: [
            'uuid',
            'product_code',
            'name',
            'sku',
            'barcode',
            'unit',
            'low_stock_threshold',
            'is_expiry_enabled',
          ],
          // NB: Op.or is a Symbol key, so Object.keys(productWhere) is always
          // empty — gate on hasSearch instead, or the search filter is dropped.
          where: hasSearch ? productWhere : undefined,
          required: hasSearch,
          include: [{ model: Category, as: 'category', attributes: ['uuid', 'name'] }],
        },
      ],
    });
  }
}

module.exports = new CurrentStockRepository();
