const currentStockRepository = require('../repositories/currentStock.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class StockProcessor {
  /**
   * Process a confirmed stock movement.
   * MUST be executed inside a database transaction to ensure Atomicity and Concurrency control.
   *
   * @param {Object} batchDef - Criteria forming a unique batch
   * @param {Object} movement - Information about the movement (in/out, quantity)
   * @param {Object} transaction - Sequelize transaction object
   */
  async process(batchDef, movement, transaction) {
    if (!transaction) {
      throw ApiError.internal('StockProcessor must run inside a transaction');
    }

    const { business_id, branch_id, product_uuid, purchase_price, expiry_date, stock_uuid } =
      batchDef;
    const { direction, quantity, selling_price, min_price, last_price } = movement;

    // Validate Quantity
    const qtyNum = parseFloat(quantity);
    if (isNaN(qtyNum) || qtyNum <= 0) {
      throw ApiError.badRequest('Movement quantity must be greater than zero');
    }

    // Step 1: Find Batch & Lock Row (SELECT ... FOR UPDATE)
    // Prefer direct UUID lookup when stock_uuid is provided (avoids price/expiry mismatch issues).
    let existingBatch;
    if (stock_uuid) {
      existingBatch = await currentStockRepository.findBatchByUuidAndLock(stock_uuid, transaction);
    } else {
      existingBatch = await currentStockRepository.findBatchAndLock(
        { business_id, branch_id, product_uuid, purchase_price, expiry_date },
        transaction,
      );
    }

    if (direction === 'in') {
      await this._handleInbound(
        existingBatch,
        qtyNum,
        { ...batchDef, selling_price, min_price: min_price || 0, last_price: last_price || 0 },
        transaction,
      );
    } else if (direction === 'out') {
      await this._handleOutbound(existingBatch, qtyNum, transaction);
    } else {
      throw ApiError.badRequest(`Unknown movement direction: ${direction}`);
    }
  }

  /**
   * IN: Addition
   */
  async _handleInbound(existingBatch, qty, newBatchPayload, transaction) {
    if (existingBatch) {
      const currentQty = parseFloat(existingBatch.available_quantity);
      const newQty = currentQty + qty;

      await currentStockRepository.updateQuantity(existingBatch.uuid, newQty, transaction);
      // new goods in a batch whose expiry was dealt with need their own alert again
      if (existingBatch.expiry_action) {
        await currentStockRepository.clearExpiryAction(existingBatch.uuid, transaction);
      }
      logger.info(
        `StockProcessor: IN - Updated batch ${existingBatch.uuid} from ${currentQty} to ${newQty}`,
      );
    } else {
      // Must supply selling_price at minimum per CurrentStock model requirements
      if (!newBatchPayload.selling_price) {
        newBatchPayload.selling_price = 0.0;
      }

      const payload = {
        ...newBatchPayload,
        available_quantity: qty,
      };

      const newBatch = await currentStockRepository.createBatch(payload, transaction);
      logger.info(`StockProcessor: IN - Created new batch ${newBatch.uuid} with qty ${qty}`);
    }
  }

  /**
   * OUT: Deduction & Deletion
   */
  async _handleOutbound(existingBatch, qty, transaction) {
    if (!existingBatch) {
      throw ApiError.badRequest(
        'Insufficient Stock: No matching batch found to fulfill this outgoing movement.',
      );
    }

    const currentQty = parseFloat(existingBatch.available_quantity);

    if (qty > currentQty) {
      throw ApiError.badRequest(
        `Insufficient Stock: Attempted to deduct ${qty}, but only ${currentQty} is available in this batch.`,
      );
    }

    const newQty = currentQty - qty;

    // Always update quantity (even to 0). Hard-deleting a batch while SalesItem or other
    // tables hold a FK reference to CurrentStock.uuid causes a FOREIGN_KEY_ERROR inside
    // the same transaction. Keeping the row at qty=0 preserves referential integrity and
    // retains the batch for historical lookups.
    await currentStockRepository.updateQuantity(existingBatch.uuid, newQty, transaction);
    logger.info(
      `StockProcessor: OUT - Deducted ${qty} from batch ${existingBatch.uuid}. Remaining: ${newQty}`,
    );
  }
}

module.exports = new StockProcessor();
