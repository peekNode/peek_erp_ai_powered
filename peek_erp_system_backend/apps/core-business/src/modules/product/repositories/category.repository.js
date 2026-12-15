const { Category } = require('../../../models');
const { Op } = require('sequelize');

class CategoryRepository {
  async create(data) {
    return await Category.create(data);
  }

  async findByBusinessAndCode(businessId, categoryCode) {
    return await Category.findOne({
      where: {
        business_id: businessId,
        category_code: categoryCode,
      },
    });
  }

  async findByIdAndBusiness(uuid, businessId) {
    return await Category.findOne({
      where: {
        uuid,
        business_id: businessId,
      },
    });
  }

  async update(uuid, data) {
    await Category.update(data, { where: { uuid } });
    return await Category.findByPk(uuid);
  }

  async softDelete(uuid, deletedBy) {
    return await Category.destroy({
      where: { uuid },
      userId: deletedBy,
    });
  }

  async countAllForBusiness(businessId) {
    return await Category.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findAllPaginated(businessId, { limit, offset, search }) {
    const whereClause = { business_id: businessId };

    if (search) {
      whereClause.name = { [Op.iLike]: `%${search}%` };
    }

    return await Category.findAndCountAll({
      where: whereClause,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new CategoryRepository();
