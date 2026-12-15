const { StockAdjustment, StockAdjustmentItem, Product, sequelize } = require('../../../models');
const { Op } = require('sequelize');

class StockAdjustmentRepository {
  async countAllForBusiness(businessId) {
    return await StockAdjustment.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, adjustmentCode) {
    return await StockAdjustment.findOne({
      where: { business_id: businessId, adjustment_code: adjustmentCode },
    });
  }

  /**
   * Create an adjustment draft with its items in a single transaction.
   */
  async createWithItems(data, items, transaction) {
    const adjustment = await StockAdjustment.create(data, { transaction });

    const itemsPayload = items.map((item) => ({
      ...item,
      stock_adjustment_uuid: adjustment.uuid,
    }));

    await StockAdjustmentItem.bulkCreate(itemsPayload, { transaction });

    return adjustment;
  }

  async findByIdAndBusiness(uuid, businessId) {
    return await StockAdjustment.findOne({
      where: { uuid, business_id: businessId },
      include: [
        {
          model: StockAdjustmentItem,
          as: 'items',
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['uuid', 'name', 'sku', 'product_code'],
              required: false,
            },
          ],
        },
      ],
    });
  }

  /**
   * Status change — optionally sets approval metadata and loss amount when approving.
   */
  async updateStatus(uuid, status, transaction, userId = null, extraFields = {}) {
    const fields = { status, ...extraFields };

    if (status === 'approved' && userId) {
      fields.approved_by = userId;
      fields.approved_at = new Date();
    }

    return await StockAdjustment.update(fields, { where: { uuid }, transaction });
  }

  async findAllPaginated(businessId, { limit, offset, status, branch_id }) {
    const whereClause = { business_id: businessId };

    if (status) whereClause.status = status;
    if (branch_id) whereClause.branch_id = branch_id;

    return await StockAdjustment.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where: whereClause,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [
        {
          model: StockAdjustmentItem,
          as: 'items',
          include: [
            {
              model: Product,
              as: 'product',
              attributes: ['uuid', 'name', 'sku', 'product_code'],
              required: false,
            },
          ],
        },
      ],
    });
  }
}

module.exports = new StockAdjustmentRepository();
