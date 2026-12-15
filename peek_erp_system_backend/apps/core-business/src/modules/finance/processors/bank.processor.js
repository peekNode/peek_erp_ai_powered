const bankRepository = require('../repositories/bank.repository');
const bankTransactionRepository = require('../repositories/bankTransaction.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class BankProcessor {
  /**
   * Processes a bank transaction atomically, updates the Bank's derived balance, and records the event securely.
   */
  async processTransaction(bankUuid, businessId, payload, transaction) {
    if (!transaction) throw ApiError.internal('BankProcessor requires a transaction.');

    const { amount, transaction_type } = payload;
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      throw ApiError.badRequest('BankTransaction amount must be strictly positive.');
    }

    // 1. Lock Bank Row
    const bank = await bankRepository.findByUuidAndBusinessLock(bankUuid, businessId, transaction);
    if (!bank) {
      throw ApiError.notFound('Bank account not found or is inactive.');
    }

    // 2. Compute New Balance
    const currentBalance = parseFloat(bank.current_balance);
    let newBalance = currentBalance;

    if (transaction_type === 'credit') {
      newBalance += amountNum;
    } else if (transaction_type === 'debit') {
      newBalance -= amountNum;
    } else {
      throw ApiError.badRequest(`Invalid transaction_type: ${transaction_type}`);
    }

    // 3. Strict Negative Validation (Requirement: No Negative Balance)
    if (newBalance < 0) {
      throw ApiError.badRequest(
        `Insufficient funds in bank account. Current balance: ${currentBalance}`,
      );
    }

    // 4. Update Bank Balance
    await bankRepository.updateBalance(bank.uuid, newBalance, transaction);

    // 5. Create Source of Truth Record
    const bankTxPayload = {
      ...payload,
      bank_uuid: bank.uuid,
      // per-branch expenses/reports filter on this; default to the account's branch
      branch_id: payload.branch_id || bank.branch_id || null,
      business_id: businessId,
    };

    const bankTransaction = await bankTransactionRepository.create(bankTxPayload, transaction);

    logger.info(
      `BankProcessor: Bank ${bank.uuid} updated. Old: ${currentBalance}, New: ${newBalance}`,
    );
    return bankTransaction;
  }
}

module.exports = new BankProcessor();
