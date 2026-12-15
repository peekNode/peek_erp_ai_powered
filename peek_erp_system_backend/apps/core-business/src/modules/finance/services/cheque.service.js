const chequeRepository = require('../repositories/cheque.repository');
const chequeProcessor = require('../processors/cheque.processor');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class ChequeService {
  /**
   * Operations for Creating Cheques
   */
  async createCheque(businessId, userId, payload) {
    const data = {
      ...payload,
      business_id: businessId,
      status: 'issued',
      created_by: userId,
    };

    const cheque = await chequeRepository.create(data, null);
    logger.info(`Cheque ${cheque.cheque_no} created and issued for business ${businessId}`);
    return cheque;
  }

  async listCheques(businessId, query) {
    const { page, limit, status, bank_uuid, issued_date } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await chequeRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      status,
      bank_uuid,
      issued_date,
    });

    return {
      cheques: rows,
      summary: await chequeRepository.summary(businessId),
      meta: { total: count, page, limit },
    };
  }

  /**
   * The Status Flow Orchestrator
   */
  async updateStatus(chequeUuid, businessId, payload) {
    const t = await sequelize.transaction();
    try {
      const { status } = payload;
      const cheque = await chequeProcessor.updateStatus(chequeUuid, businessId, status, t);
      await t.commit();
      logger.info(`Successfully orchestrated Cheque Status update for ${chequeUuid} to ${status}`);
      return cheque;
    } catch (e) {
      await t.rollback();
      logger.error(`Orchestrating Cheque update failed: ${e.message}`);
      throw e;
    }
  }
}

module.exports = new ChequeService();
