const supplierRepository = require('../repositories/supplier.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { generateCode } = require('../../../utils/codeGenerator');

class SupplierService {
  async createSupplier(businessId, userId, payload) {
    if (!payload.supplier_code) {
      payload.supplier_code = await generateCode('SUP', businessId, supplierRepository);
    }
    const existing = await supplierRepository.findByBusinessAndCode(
      businessId,
      payload.supplier_code,
    );
    if (existing) {
      throw ApiError.conflict(`Supplier with code ${payload.supplier_code} already exists.`);
    }

    const data = {
      ...payload,
      business_id: businessId,
      status: 'active',
      created_by: userId,
    };

    const supplier = await supplierRepository.create(data, null);
    logger.info(`Supplier ${supplier.supplier_code} created for business ${businessId}`);
    return supplier;
  }

  async getSupplier(uuid, businessId) {
    const supplier = await supplierRepository.findByUuidAndBusiness(uuid, businessId);
    if (!supplier) {
      throw ApiError.notFound('Supplier not found.');
    }
    return supplier;
  }

  async updateSupplier(uuid, businessId, payload) {
    // Verifies jurisdiction implicitly
    await this.getSupplier(uuid, businessId);

    await supplierRepository.update(uuid, payload, null);
    logger.info(`Supplier ${uuid} configurations updated.`);
    return true;
  }

  async setStatus(uuid, businessId, status) {
    await this.getSupplier(uuid, businessId);
    await supplierRepository.updateStatus(uuid, status, null);
    logger.info(`Supplier ${uuid} mapped status -> ${status}.`);
    return true;
  }

  async listSuppliers(businessId, query) {
    const { page, limit, search, status } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await supplierRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      search,
      status,
    });

    return {
      suppliers: rows,
      meta: {
        total: count,
        page: parseInt(page || 1),
        limit: parseInt(limit || 10),
      },
    };
  }
}

module.exports = new SupplierService();
