const { Customer, LoyaltyPoints } = require('../../../models');

class CustomerRepository {
  async create(payload, transaction) {
    return await Customer.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await Customer.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findByBusinessAndCode(businessId, code) {
    return await Customer.findOne({
      where: { business_id: businessId, customer_code: code },
      paranoid: false,
    });
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await Customer.findOne({
      where: { uuid, business_id: businessId },
      include: [{ model: LoyaltyPoints, as: 'loyalty' }],
    });
  }

  async update(uuid, payload, transaction) {
    return await Customer.update(payload, {
      where: { uuid },
      transaction,
    });
  }

  async updateBadge(uuid, badge, transaction) {
    return await Customer.update({ badge }, { where: { uuid }, transaction });
  }

  // Soft delete functionality utilizing paranoid if available, else flag mapping
  async delete(uuid, transaction) {
    return await Customer.destroy({
      where: { uuid },
      transaction,
    });
  }

  async findAllPaginated(businessId, { limit, offset, search }) {
    const where = { business_id: businessId };

    // Abstract search implementation map to Code, Name, Email, or Phone
    if (search) {
      const Op = require('sequelize').Op;
      where[Op.or] = [
        { customer_code: { [Op.iLike]: `%${search}%` } },
        { name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { phone: { [Op.iLike]: `%${search}%` } },
      ];
    }

    return await Customer.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [{ model: LoyaltyPoints, as: 'loyalty' }],
    });
  }
}

module.exports = new CustomerRepository();
