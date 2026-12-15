const chequeRepository = require('../repositories/cheque.repository');
const bankProcessor = require('./bank.processor');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { uniqueRef } = require('../../../utils/uniqueRef');

class ChequeProcessor {
  /**
   * Status options: issued, cleared, bounced, cancelled
   * A 'cleared' cheque triggers an actual mapped bank processor transaction.
   * A 'bounced' cheque that *was* previously cleared triggers a reversing counter-transaction.
   */
  async updateStatus(chequeUuid, businessId, newStatus, transaction) {
    if (!transaction) throw ApiError.internal('ChequeProcessor requires a transaction.');

    // 1. Lock Cheque
    const cheque = await chequeRepository.findByUuidAndBusinessLock(
      chequeUuid,
      businessId,
      transaction,
    );
    if (!cheque) {
      throw ApiError.notFound('Cheque not found.');
    }

    if (cheque.status === newStatus) {
      throw ApiError.badRequest(`Cheque is already ${newStatus}.`);
    }

    // 2. Clear Cheque logic
    if (newStatus === 'cleared') {
      if (cheque.status !== 'issued') {
        throw ApiError.badRequest(
          `Only 'issued' cheques can be 'cleared'. Current status: ${cheque.status}`,
        );
      }

      // Deduct from bank or Add to bank depending on the original transaction_type
      // For this model, transaction_type on Cheque was just a STRING. We assume "out" means payment, "in" means receipt.
      const bankTxDirection = cheque.transaction_type === 'in' ? 'credit' : 'debit';

      const bankPayload = {
        // cheque_no can fill the 30-char column on its own; it is kept in the reason
        transaction_code: uniqueRef('BX-CHQ'),
        transaction_type: bankTxDirection,
        amount: parseFloat(cheque.amount),
        reference_type: 'cheque_cleared',
        reference_uuid: cheque.uuid,
        reason: `Cheque ${cheque.cheque_no} Cleared`,
        created_by: cheque.updated_by || cheque.created_by,
      };

      await bankProcessor.processTransaction(
        cheque.bank_uuid,
        businessId,
        bankPayload,
        transaction,
      );
      logger.info(
        `ChequeProcessor: Cleared cheque ${cheque.uuid}. Connected BankTransaction created.`,
      );
    }

    // 3. Bounce previously cleared Cheque logic (creates counter transaction to balance audit logs)
    if (newStatus === 'bounced' && cheque.status === 'cleared') {
      const reverseTxDirection = cheque.transaction_type === 'in' ? 'debit' : 'credit';

      const counterPayload = {
        transaction_code: uniqueRef('BX-REV'),
        transaction_type: reverseTxDirection,
        amount: parseFloat(cheque.amount),
        reference_type: 'cheque_bounced',
        reference_uuid: cheque.uuid,
        reason: `Reverse Entry - Cheque ${cheque.cheque_no} Bounced`,
        created_by: cheque.updated_by || cheque.created_by,
      };

      await bankProcessor.processTransaction(
        cheque.bank_uuid,
        businessId,
        counterPayload,
        transaction,
      );
      logger.info(
        `ChequeProcessor: Reversed bounced cheque ${cheque.uuid}. Connected BankTransaction created.`,
      );
    }

    // 4. Finally flip status natively
    await chequeRepository.updateStatus(cheque.uuid, newStatus, transaction);

    return cheque;
  }
}

module.exports = new ChequeProcessor();
