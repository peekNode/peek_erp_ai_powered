const contractProcessor = require('../processors/contract.processor');
const contractRepository = require('../repositories/contract.repository');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class ContractService {
  async initContract(supplierUuid, businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const data = { ...payload, created_by: userId };
      const contract = await contractProcessor.createInitial(supplierUuid, businessId, data, t);

      await t.commit();
      return contract;
    } catch (e) {
      await t.rollback();
      logger.error(`Initial Contract creation failed: ${e.message}`);
      throw e;
    }
  }

  async upgradeContract(supplierUuid, businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const data = { ...payload, created_by: userId };
      // Pushes version natively inside the strict isolation boundaries
      const newContractVersion = await contractProcessor.upgradeVersion(
        supplierUuid,
        businessId,
        data,
        t,
      );

      await t.commit();
      return newContractVersion;
    } catch (e) {
      await t.rollback();
      logger.error(`Contract versioning upgrade failed: ${e.message}`);
      throw e;
    }
  }

  async cancelContract(supplierUuid, businessId, cancelReason) {
    const t = await sequelize.transaction();
    try {
      const result = await contractProcessor.terminateActive(
        supplierUuid,
        businessId,
        cancelReason,
        t,
      );
      await t.commit();
      return result;
    } catch (e) {
      await t.rollback();
      logger.error(`Contract termination failed: ${e.message}`);
      throw e;
    }
  }

  async listContracts(businessId, query) {
    const { page, limit, supplier_uuid, status, search_date } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await contractRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      supplier_uuid,
      status,
      search_date,
    });

    return {
      contracts: rows,
      meta: { total: count, page, limit },
    };
  }
}

module.exports = new ContractService();
