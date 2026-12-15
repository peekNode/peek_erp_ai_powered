const { StockMovement, Product, sequelize } = require('../../../models');
const { Op } = require('sequelize');

class StockMovementRepository {
  /**
   * The single source of truth for all stock changes.
   * This is wrapped inside the same transaction as the StockProcessor.
   */
  async create(payload, transaction) {
    return await StockMovement.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await StockMovement.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, movementCode) {
    return await StockMovement.findOne({
      where: { business_id: businessId, movement_code: movementCode },
    });
  }

  /**
   * Complex query allowing filters for business reporting.
   */
  async findAllPaginated(businessId, { limit, offset, product_uuid, branch_id }) {
    const whereClause = { business_id: businessId };

    if (product_uuid) whereClause.product_uuid = product_uuid;
    if (branch_id) whereClause.branch_id = branch_id;

    return await StockMovement.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where: whereClause,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [
        {
          model: Product,
          as: 'product',
          attributes: ['uuid', 'product_code', 'name', 'sku'],
          required: false,
        },
      ],
    });
  }
}

module.exports = new StockMovementRepository();
