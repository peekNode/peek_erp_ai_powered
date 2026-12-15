const { InstallmentPlan, Product } = require('../../../models');
const { Op } = require('sequelize');

class InstallmentPlanRepository {
  async create(payload, transaction) {
    return await InstallmentPlan.create(payload, { transaction });
  }

  async upsertForProduct(businessId, productUuid, payload, transaction) {
    const existing = await InstallmentPlan.findOne({
      where: { business_id: businessId, product_uuid: productUuid },
      transaction,
    });
    if (existing) {
      await existing.update(payload, { transaction });
      return existing;
    }
    return await InstallmentPlan.create(
      { ...payload, business_id: businessId, product_uuid: productUuid },
      { transaction },
    );
  }

  async findByBusinessAndProduct(businessId, productUuid) {
    return await InstallmentPlan.findOne({
      where: { business_id: businessId, product_uuid: productUuid, is_active: true },
      include: [{ model: Product, as: 'product', attributes: ['uuid', 'name', 'sku'] }],
      order: [['created_at', 'DESC']],
    });
  }

  async findByUuid(uuid) {
    return await InstallmentPlan.findByPk(uuid, {
      include: [{ model: Product, as: 'product', attributes: ['uuid', 'name', 'sku'] }],
    });
  }

  async findAllForBusiness(businessId, { limit = 20, offset = 0 }) {
    return await InstallmentPlan.findAndCountAll({
      distinct: true, // count parent rows, not joined include rows
      where: { business_id: businessId, is_active: true },
      include: [{ model: Product, as: 'product', attributes: ['uuid', 'name', 'sku', 'unit'] }],
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });
  }

  async countAllForBusiness(businessId) {
    return await InstallmentPlan.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, code) {
    return await InstallmentPlan.findOne({
      where: { business_id: businessId, plan_code: code },
      paranoid: false,
    });
  }
}

module.exports = new InstallmentPlanRepository();
