const stockAdjustmentRepository = require('../repositories/stockAdjustment.repository');
const stockMovementService = require('./stockMovement.service');
const { generateCode } = require('../../../utils/codeGenerator');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const internalAnalyticsService = require('../../analytics/services/internal.service');

class StockAdjustmentService {
  /**
   * Statuses enum: pending, approved, rejected
   */
  async createDraft(businessId, userId, payload) {
    const {
      branch_id,
      adjustment_type,
      reason,
      destination_branch_id,
      connected_party_type,
      connected_party_uuid,
      items,
    } = payload;

    const adjustment_code = await generateCode('ADJ', businessId, stockAdjustmentRepository);

    const data = {
      adjustment_code,
      business_id: businessId,
      branch_id,
      adjustment_type,
      destination_branch_id: destination_branch_id || null,
      connected_party_type: connected_party_type || null,
      connected_party_uuid: connected_party_uuid || null,
      status: 'pending',
      reason,
      created_by: userId,
    };

    const t = await sequelize.transaction();
    try {
      const adjustment = await stockAdjustmentRepository.createWithItems(data, items, t);
      await t.commit();
      logger.info(`Adjustment draft created: ${adjustment.uuid}`);
      return adjustment;
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }

  async listAdjustments(businessId, query) {
    const { page, limit, status, branch_id } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await stockAdjustmentRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      status,
      branch_id,
    });

    return {
      adjustments: rows,
      meta: {
        total: count,
        page: parseInt(page || 1),
        limit: parseInt(limit || 10),
        total_pages: Math.ceil(count / (limit || 10)),
      },
    };
  }

  async getAdjustment(uuid, businessId) {
    const adjustment = await stockAdjustmentRepository.findByIdAndBusiness(uuid, businessId);
    if (!adjustment) throw ApiError.notFound('Stock adjustment not found.');
    return adjustment;
  }

  async approveAdjustment(uuid, businessId, userId) {
    const adjustment = await this.getAdjustment(uuid, businessId);

    if (adjustment.status !== 'pending') {
      throw ApiError.badRequest(`Cannot approve adjustment with status: ${adjustment.status}`);
    }

    // Compute total loss value for write-off type adjustments
    const LOSS_TYPES = ['expired_disposal', 'damage_write_off'];
    let totalLossAmount = 0;
    if (LOSS_TYPES.includes(adjustment.adjustment_type)) {
      totalLossAmount = adjustment.items.reduce((sum, item) => {
        if (item.adjustment_type === 'decrease') {
          const qty = Math.abs(parseFloat(item.quantity));
          const price = parseFloat(item.purchase_price || 0);
          return sum + qty * price;
        }
        return sum;
      }, 0);
    }

    // Everything runs inside ONE transaction — status update AND all stock movements.
    // If any movement fails the whole operation rolls back cleanly.
    const t = await sequelize.transaction();
    try {
      // 1. Mark as approved (with metadata and optional loss amount)
      await stockAdjustmentRepository.updateStatus(uuid, 'approved', t, userId, {
        total_loss_amount: parseFloat(totalLossAmount.toFixed(2)),
      });

      // 2. Process each item's stock movement within the same transaction
      for (const item of adjustment.items) {
        const qty = Math.abs(parseFloat(item.quantity));
        const baseCode = `MOV-ADJ-${Date.now()}-${item.uuid.substring(0, 8)}`;

        let movementPayload;

        if (adjustment.adjustment_type === 'branch_transfer') {
          movementPayload = {
            movement_code: baseCode,
            branch_id: adjustment.branch_id,
            product_uuid: item.product_uuid,
            stock_uuid: item.stock_uuid || null,
            movement_type: 'transfer',
            quantity: qty,
            purchase_price: item.purchase_price || 0.0,
            selling_price: 0.0,
            destination_branch_id: adjustment.destination_branch_id,
            reference_type: 'stock_adjustment',
            reference_uuid: adjustment.uuid,
            remarks: adjustment.reason,
          };
        } else {
          movementPayload = {
            movement_code: baseCode,
            branch_id: adjustment.branch_id,
            product_uuid: item.product_uuid,
            stock_uuid: item.stock_uuid || null,
            movement_type: 'adjustment',
            movement_direction: item.adjustment_type === 'decrease' ? 'out' : 'in',
            quantity: qty,
            purchase_price: item.purchase_price || 0.0,
            selling_price: 0.0,
            reference_type: 'stock_adjustment',
            reference_uuid: adjustment.uuid,
            remarks: `[${adjustment.adjustment_type}] ${adjustment.reason}`,
          };
        }

        // Pass the outer transaction — recordMovement will NOT commit/rollback independently
        await stockMovementService.recordMovement(businessId, userId, movementPayload, t);
      }

      // 3. Commit everything together — status + all movements atomically
      await t.commit();
      internalAnalyticsService
        .updateStockLossAnalytics(businessId, adjustment.branch_id, new Date(), totalLossAmount)
        .catch((e) => logger.warn(`Adjustment ${uuid}: daily figures not updated: ${e.message}`));

      logger.info(
        `Adjustment ${uuid} (${adjustment.adjustment_type}) approved atomically. Loss: ${totalLossAmount.toFixed(2)}`,
      );
      return { approved: true, total_loss_amount: totalLossAmount };
    } catch (e) {
      await t.rollback();
      logger.error(`Adjustment approval failed and rolled back: ${e.message}`);
      throw e;
    }
  }

  async rejectAdjustment(uuid, businessId, userId) {
    const adjustment = await this.getAdjustment(uuid, businessId);

    if (adjustment.status !== 'pending') {
      throw ApiError.badRequest(`Cannot reject adjustment with status: ${adjustment.status}`);
    }

    const t = await sequelize.transaction();
    try {
      await stockAdjustmentRepository.updateStatus(uuid, 'rejected', t);
      await t.commit();
      return true;
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }
}

module.exports = new StockAdjustmentService();
