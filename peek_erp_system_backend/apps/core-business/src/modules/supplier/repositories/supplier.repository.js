const { Supplier, SupplierContact, SupplierContract } = require('../../../models');

class SupplierRepository {
  async create(payload, transaction) {
    return await Supplier.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await Supplier.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findByBusinessAndCode(businessId, code) {
    return await Supplier.findOne({
      where: { business_id: businessId, supplier_code: code },
      paranoid: false,
    });
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await Supplier.findOne({
      where: { uuid, business_id: businessId },
      include: [
        { model: SupplierContact, as: 'contacts' },
        { model: SupplierContract, as: 'contracts', required: false },
      ],
    });
  }

  async update(uuid, payload, transaction) {
    return await Supplier.update(payload, {
      where: { uuid },
      transaction,
    });
  }

  async updateStatus(uuid, status, transaction) {
    return await Supplier.update({ status }, { where: { uuid }, transaction });
  }

  async findAllPaginated(businessId, { limit, offset, search, status }) {
    const where = { business_id: businessId };

    if (status) where.status = status;

    if (search) {
      const Op = require('sequelize').Op;
      where[Op.or] = [
        { supplier_code: { [Op.iLike]: `%${search}%` } },
        { name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { phone: { [Op.iLike]: `%${search}%` } },
      ];
    }

    return await Supplier.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [
        {
          model: SupplierContract,
          as: 'contracts',
          where: { status: 'active' },
          required: false,
        },
      ],
    });
  }
}

module.exports = new SupplierRepository();
