const salesOrchestrator = require('../orchestrators/sales.orchestrator');
const returnRepository = require('../repositories/return.repository');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class ReturnService {
  /**
   * Create a pending return — no downstream side effects until approval.
   */
  async createReturn(userId, payload) {
    const t = await sequelize.transaction();
    try {
      if (!payload.items || payload.items.length === 0) {
        throw ApiError.badRequest('A return must include at least one item.');
      }

      let totalReturnAmount = 0;
      payload.items.forEach((item) => {
        totalReturnAmount += parseFloat(item.quantity) * parseFloat(item.unit_price);
      });

      const returnData = {
        sales_return_code: payload.sales_return_code,
        sales_id: payload.sales_uuid,
        customer_id: payload.customer_uuid || null,
        return_date: payload.return_date || new Date(),
        total_return_amount: totalReturnAmount,
        // the API says 'bank'; the sales_returns enum calls it 'bank_transfer'
        refund_method: payload.refund_method === 'bank' ? 'bank_transfer' : payload.refund_method,
        refund_status: 'pending',
        approval_status: 'pending',
        created_by: userId,
      };

      const salesReturn = await returnRepository.createWithItems(returnData, payload.items, t);
      await t.commit();
      logger.info(`ReturnService: Return ${salesReturn.uuid} drafted as pending.`);
      return salesReturn;
    } catch (err) {
      await t.rollback();
      logger.error(`ReturnService: Return creation rolled back. Reason: ${err.message}`);
      throw err;
    }
  }

  /**
   * Approve a return — triggers the full orchestration reversal.
   */
  async approveReturn(returnUuid) {
    const t = await sequelize.transaction();
    try {
      await salesOrchestrator.executeReturnApproval(returnUuid, t);
      await t.commit();
      logger.info(`ReturnService: Return ${returnUuid} approved and processed.`);
      return true;
    } catch (err) {
      await t.rollback();
      logger.error(`ReturnService: Return approval rolled back. Reason: ${err.message}`);
      throw err;
    }
  }

  /**
   * Reject a return — no downstream changes, just status update.
   */
  async rejectReturn(returnUuid) {
    const t = await sequelize.transaction();
    try {
      const salesReturn = await returnRepository.findByUuidLock(returnUuid, t);
      if (!salesReturn) throw ApiError.notFound('Return not found.');
      if (salesReturn.approval_status !== 'pending') {
        throw ApiError.badRequest(
          `Only pending returns can be rejected. Current status: ${salesReturn.approval_status}`,
        );
      }
      await returnRepository.updateApprovalStatus(returnUuid, 'rejected', 'failed', t);
      await t.commit();
      return true;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }
}

module.exports = new ReturnService();
