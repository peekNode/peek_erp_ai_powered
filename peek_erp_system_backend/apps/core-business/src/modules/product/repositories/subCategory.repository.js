const { SubCategory, Category } = require('../../../models');
const { Op } = require('sequelize');

class SubCategoryRepository {
  async create(data) {
    return await SubCategory.create(data);
  }

  async findByBusinessAndCode(businessId, subCategoryCode) {
    return await SubCategory.findOne({
      where: {
        business_id: businessId,
        sub_category_code: subCategoryCode,
      },
    });
  }

  async findByIdAndBusiness(uuid, businessId) {
    return await SubCategory.findOne({
      where: {
        uuid,
        business_id: businessId,
      },
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['uuid', 'category_code', 'name'],
        },
      ],
    });
  }

  async update(uuid, data) {
    await SubCategory.update(data, { where: { uuid } });
    return await SubCategory.findByPk(uuid);
  }

  async softDelete(uuid, deletedBy) {
    return await SubCategory.destroy({
      where: { uuid },
      userId: deletedBy,
    });
  }

  async countAllForBusiness(businessId) {
    return await SubCategory.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findAllPaginated(businessId, { limit, offset, search, category_uuid }) {
    const whereClause = { business_id: businessId };

    if (search) {
      whereClause.name = { [Op.iLike]: `%${search}%` };
    }

    if (category_uuid) {
      whereClause.category_uuid = category_uuid;
    }

    return await SubCategory.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where: whereClause,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['uuid', 'category_code', 'name'],
        },
      ],
    });
  }
}

module.exports = new SubCategoryRepository();
