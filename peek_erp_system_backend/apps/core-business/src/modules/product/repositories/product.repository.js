const { Product, Category, SubCategory, Brand } = require('../../../models');
const { Op } = require('sequelize');

class ProductRepository {
  async create(data) {
    return await Product.create(data);
  }

  async findByBusinessAndCode(businessId, productCode) {
    return await Product.findOne({
      where: {
        business_id: businessId,
        product_code: productCode,
      },
    });
  }

  async findByIdAndBusiness(uuid, businessId) {
    return await Product.findOne({
      where: {
        uuid,
        business_id: businessId,
      },
      include: [
        { model: Category, as: 'category', attributes: ['uuid', 'category_code', 'name'] },
        {
          model: SubCategory,
          as: 'subCategory',
          attributes: ['uuid', 'sub_category_code', 'name'],
        },
        { model: Brand, as: 'brand', attributes: ['uuid', 'brand_code', 'name'] },
      ],
    });
  }

  async update(uuid, data) {
    await Product.update(data, { where: { uuid } });
    return await Product.findByPk(uuid);
  }

  async softDelete(uuid, deletedBy) {
    return await Product.destroy({
      where: { uuid },
      userId: deletedBy,
    });
  }

  async countAllForBusiness(businessId) {
    return await Product.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findAllPaginated(businessId, { limit, offset, search, category_uuid, brand_uuid }) {
    const whereClause = { business_id: businessId };

    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { sku: { [Op.iLike]: `%${search}%` } },
        { barcode: { [Op.iLike]: `%${search}%` } },
        { product_code: { [Op.iLike]: `%${search}%` } },
      ];
    }

    if (category_uuid) {
      whereClause.category_uuid = category_uuid;
    }

    if (brand_uuid) {
      whereClause.brand_uuid = brand_uuid;
    }

    return await Product.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where: whereClause,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [
        { model: Category, as: 'category', attributes: ['uuid', 'category_code', 'name'] },
        {
          model: SubCategory,
          as: 'subCategory',
          attributes: ['uuid', 'sub_category_code', 'name'],
        },
        { model: Brand, as: 'brand', attributes: ['uuid', 'brand_code', 'name'] },
      ],
    });
  }
}

module.exports = new ProductRepository();
