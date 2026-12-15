const { SupplierContract } = require('../../../models');

class ContractRepository {
  async create(payload, transaction) {
    return await SupplierContract.create(payload, { transaction });
  }

  async countAllForBusiness(businessId) {
    return await SupplierContract.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findByBusinessAndCode(businessId, code) {
    return await SupplierContract.findOne({
      where: { business_id: businessId, contract_code: code },
      paranoid: false,
    });
  }

  async findActiveBySupplierLock(supplierUuid, businessId, transaction) {
    return await SupplierContract.findOne({
      where: {
        supplier_uuid: supplierUuid,
        business_id: businessId,
        status: 'active',
      }, // Assuming max 1 active per the business rules
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await SupplierContract.findOne({
      where: { uuid, business_id: businessId },
    });
  }

  async updateStatus(uuid, status, cancelReason = null, transaction) {
    const payload = { status };
    if (cancelReason) payload.cancel_reason = cancelReason;

    return await SupplierContract.update(payload, { where: { uuid }, transaction });
  }

  async findAllPaginated(businessId, { limit, offset, supplier_uuid, status, search_date }) {
    const where = { business_id: businessId };

    if (supplier_uuid) where.supplier_uuid = supplier_uuid;
    if (status) where.status = status;

    if (search_date) {
      const Op = require('sequelize').Op;
      // Find contracts that encompass this date
      where.start_date = { [Op.lte]: search_date };
      where.end_date = { [Op.gte]: search_date };
    }

    return await SupplierContract.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }
}

module.exports = new ContractRepository();
