const { Brand } = require('../../../models');
const { Op } = require('sequelize');

class BrandRepository {
  async create(data) {
    return await Brand.create(data);
  }

  async findByBusinessAndCode(businessId, brandCode) {
    return await Brand.findOne({
      where: {
        business_id: businessId,
        brand_code: brandCode,
      },
    });
  }

  async findByIdAndBusiness(uuid, businessId) {
    return await Brand.findOne({
      where: {
        uuid,
        business_id: businessId,
      },
    });
  }

  async update(uuid, data) {
    // data must already include updated_by if applicable
    await Brand.update(data, { where: { uuid } });
    return await Brand.findByPk(uuid);
  }

  async softDelete(uuid, deletedBy) {
    return await Brand.destroy({
      where: { uuid },
      // Sequelize hook requires the options.userId injection structure we made
      // but since we passed it in data, we can just let hook run
      userId: deletedBy,
    });
  }

  async countAllForBusiness(businessId) {
    return await Brand.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findAllPaginated(businessId, { limit, offset, search }) {
    const whereClause = { business_id: businessId };

    if (search) {
      whereClause.name = { [Op.iLike]: `%${search}%` };
    }

    return await Brand.findAndCountAll({
      where: whereClause,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new BrandRepository();
