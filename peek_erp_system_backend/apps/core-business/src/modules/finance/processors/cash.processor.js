const cashTransactionRepository = require('../repositories/cashTransaction.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class CashProcessor {
  /**
   * Unlike Bank, Cash typically lacks a parent lock table in this schema configuration.
   * We calculate available balance on the fly and enforce limits natively within the transaction orchestrator.
   */
  async processCashTransaction(businessId, payload, transaction) {
    if (!transaction) throw ApiError.internal('CashProcessor requires a transaction.');

    const { amount, transaction_type } = payload;
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      throw ApiError.badRequest('CashTransaction amount must be strictly positive.');
    }

    if (transaction_type === 'out') {
      // Since cash transactions are serialized via JS aggregation (not database row locking directly like Banks),
      // we fetch the DB sum natively. While another transaction could slip in, high-volume cash transactions
      // might require a "Till" row. For now, we enforce negative logic here.
      const currentSum = await cashTransactionRepository.getTotalCashBalance(businessId);
      if (currentSum - amountNum < 0) {
        throw ApiError.badRequest(`Insufficient Cash resources. Available: ${currentSum}`);
      }
    }

    const cashTxPayload = {
      ...payload,
      business_id: businessId,
    };

    // Create cash trace
    const cashTransaction = await cashTransactionRepository.create(cashTxPayload, transaction);

    logger.info(
      `CashProcessor: Recorded ${transaction_type} of ${amountNum} for business ${businessId}`,
    );
    return cashTransaction;
  }
}

module.exports = new CashProcessor();
