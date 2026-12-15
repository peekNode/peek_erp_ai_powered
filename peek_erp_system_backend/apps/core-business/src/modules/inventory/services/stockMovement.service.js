const stockMovementRepository = require('../repositories/stockMovement.repository');
const stockProcessor = require('../processors/stock.processor');
const currentStockRepository = require('../repositories/currentStock.repository');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class StockMovementService {
  /**
   * The sole orchestrator of real-time inventory alterations.
   *
   * @param {string}   businessId
   * @param {string}   userId
   * @param {object}   payload
   * @param {object}   [externalTransaction] - When provided the caller owns commit/rollback.
   *                                           Pass this when multiple movements must be atomic
   *                                           together (e.g. stock adjustment approval).
   */
  async recordMovement(businessId, userId, payload, externalTransaction = null) {
    const {
      movement_code,
      branch_id,
      product_uuid,
      movement_type,
      quantity,
      purchase_price,
      selling_price,
      expiry_date,
      stock_uuid, // direct batch reference — preferred over price/expiry matching
      destination_branch_id, // exclusively used when movement_type === 'transfer'
    } = payload;

    if (movement_type === 'transfer' && !destination_branch_id) {
      throw ApiError.badRequest('Transfers require a destination_branch_id.');
    }

    if (movement_type === 'transfer' && branch_id === destination_branch_id) {
      throw ApiError.badRequest('Cannot transfer stock to the same branch.');
    }

    // Determine primary movement direction natively
    let primaryDirection = 'in';
    if (movement_type === 'sale') primaryDirection = 'out';
    else if (movement_type === 'purchase') primaryDirection = 'in';
    else if (movement_type === 'transfer')
      primaryDirection = 'out'; // originating is an out
    else if (movement_type === 'adjustment') {
      primaryDirection = payload.movement_direction;
      if (!['in', 'out'].includes(primaryDirection)) {
        throw ApiError.badRequest(
          "Adjustments must specify a valid movement_direction ('in' or 'out').",
        );
      }
    }

    // Use caller's transaction if provided; otherwise manage our own.
    const t = externalTransaction || (await sequelize.transaction());
    const ownTransaction = !externalTransaction;

    try {
      // 1. Build Base Movement Object
      const baseMovement = {
        movement_code,
        business_id: businessId,
        product_uuid,
        movement_type,
        reference_type: payload.reference_type || null,
        reference_uuid: payload.reference_uuid || null,
        remarks: payload.remarks || null,
        created_by: userId,
      };

      // 2. Map the defining criteria for the Batch Row
      const batchDef = {
        business_id: businessId,
        branch_id,
        product_uuid,
        purchase_price: purchase_price || 0.0,
        expiry_date: expiry_date || null,
        stock_uuid: stock_uuid || null, // direct lookup when available
      };

      const primaryMovement = {
        ...baseMovement,
        branch_id,
        movement_direction: primaryDirection,
        quantity,
      };

      // 3. For transfers: lock and read the source batch BEFORE the OUT movement consumes/deletes it.
      //    This preserves all pricing & expiry details so the destination batch is an exact mirror.
      let sourceBatch = null;
      if (movement_type === 'transfer') {
        if (batchDef.stock_uuid) {
          sourceBatch = await currentStockRepository.findBatchByUuidAndLock(batchDef.stock_uuid, t);
        } else {
          sourceBatch = await currentStockRepository.findBatchAndLock(batchDef, t);
        }
        if (!sourceBatch) {
          throw ApiError.badRequest(
            `Transfer failed: no matching stock batch found in source branch for product ${product_uuid}.`,
          );
        }
      }

      // 4. Create the log and Process the Stock (source OUT)
      await stockMovementRepository.create(primaryMovement, t);
      await stockProcessor.process(
        batchDef,
        { direction: primaryDirection, quantity, selling_price },
        t,
      );

      // 5. Handle Dual-Operation for Transfers (destination IN)
      if (movement_type === 'transfer') {
        const srcSell = parseFloat(sourceBatch.selling_price);
        const srcBuy = parseFloat(sourceBatch.purchase_price);
        const srcMin = parseFloat(sourceBatch.min_price || 0);
        const srcLast = parseFloat(sourceBatch.last_price || 0);
        const srcExpiry = sourceBatch.expiry_date || null;

        const destMovement = {
          ...baseMovement,
          branch_id: destination_branch_id,
          movement_direction: 'in',
          quantity,
          remarks: `Transferred in from branch ${branch_id}`,
        };

        // Destination batch mirrors the source — same purchase price, selling price,
        // min price, last price, and expiry date.
        const destBatchDef = {
          business_id: businessId,
          branch_id: destination_branch_id,
          product_uuid,
          purchase_price: srcBuy,
          expiry_date: srcExpiry,
          // No stock_uuid — destination batch is matched or created by criteria
        };

        await stockMovementRepository.create(destMovement, t);
        await stockProcessor.process(
          destBatchDef,
          {
            direction: 'in',
            quantity,
            selling_price: srcSell,
            min_price: srcMin,
            last_price: srcLast,
          },
          t,
        );

        logger.info(
          `Transfer: moved ${quantity} of ${product_uuid} from branch ${branch_id} → ${destination_branch_id}` +
            ` [buy=${srcBuy}, sell=${srcSell}, expiry=${srcExpiry}]`,
        );
      }

      if (ownTransaction) await t.commit();
      logger.info(`Recorded ${movement_type} stock movement for product ${product_uuid}`);
      return { success: true };
    } catch (error) {
      if (ownTransaction) await t.rollback();
      logger.error(`Stock movement transaction failed: ${error.message}`);
      throw error;
    }
  }

  async listMovements(businessId, query) {
    const { page, limit, product_uuid, branch_id } = query;
    const offset = (page - 1) * limit;

    const { count, rows } = await stockMovementRepository.findAllPaginated(businessId, {
      limit,
      offset,
      product_uuid,
      branch_id,
    });

    return {
      movements: rows,
      meta: {
        total: count,
        page,
        limit,
        total_pages: Math.ceil(count / limit),
      },
    };
  }
}

module.exports = new StockMovementService();
