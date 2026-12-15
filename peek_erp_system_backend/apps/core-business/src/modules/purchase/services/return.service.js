const returnRepository = require('../repositories/return.repository');
const purchaseOrchestrator = require('../orchestrators/purchase.orchestrator');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class ReturnService {
  /**
   * Generates a pending Purchase Return log entirely disconnected from absolute Inventory / Analytic impacts natively until explicitly Approved manually.
   */
  async appendPendingReturn(userId, payload) {
    const t = await sequelize.transaction();
    try {
      if (!payload.items || payload.items.length === 0) {
        throw ApiError.badRequest(
          'A Return requires at least one Item physically mapped to deduce.',
        );
      }

      let returnSubtractionTotal = 0;
      payload.items.forEach((item) => {
        returnSubtractionTotal += parseFloat(item.quantity) * parseFloat(item.unit_cost);
      });

      const data = {
        purchase_return_id: payload.purchase_return_id,
        purchase_id: payload.purchase_uuid,
        supplier_id: payload.supplier_uuid,
        return_date: payload.return_date || new Date(),
        total_return_amount: returnSubtractionTotal,
        reason: payload.reason,
        approval_status: 'pending',
        created_by: userId,
      };

      const purchaseReturn = await returnRepository.createWithItems(data, payload.items, t);
      await t.commit();
      logger.info(
        `Purchase Return ${purchaseReturn.purchase_return_id} drafted sequentially requiring explicit Authorization triggers.`,
      );
      return purchaseReturn;
    } catch (e) {
      await t.rollback();
      logger.error(`Return creation intrinsically blocked natively: ${e.message}`);
      throw e;
    }
  }

  async hitApproval(returnUuid, businessId) {
    const t = await sequelize.transaction();
    try {
      // Orchestrator entirely computes absolute impacts across modules dynamically and updates status = 'approved' structurally.
      const executed = await purchaseOrchestrator.executeReturnApproval(returnUuid, businessId, t);
      await t.commit();
      return executed;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  async hitRejection(returnUuid) {
    const t = await sequelize.transaction();
    try {
      const pendingLog = await returnRepository.findByUuidLock(returnUuid, t);
      if (!pendingLog) throw ApiError.notFound('Return log not structurally located.');

      if (pendingLog.approval_status !== 'pending') {
        throw ApiError.badRequest(
          'Can safely drop only logically mapped pending variables natively.',
        );
      }

      await returnRepository.updateStatus(returnUuid, 'rejected', t);
      await t.commit();
      return true;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }
}

module.exports = new ReturnService();
