const creditRepository = require('../repositories/credit.repository');
const creditProcessor = require('../processors/credit.processor');
const bankProcessor = require('../processors/bank.processor');
const cashProcessor = require('../processors/cash.processor');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { generateCode } = require('../../../utils/codeGenerator');
const { uniqueRef } = require('../../../utils/uniqueRef');
const logger = require('../../../globals/logger');

class CreditService {
  /**
   * Operations for Creating Credits
   */
  async createCredit(businessId, userId, payload) {
    let credit_code = payload.credit_code;
    if (!credit_code) {
      credit_code = await generateCode('CRD', businessId, creditRepository);
    }

    const data = {
      ...payload,
      credit_code,
      business_id: businessId,
      status: 'active',
      created_by: userId,
    };

    const credit = await creditRepository.create(data, null);
    logger.info(`Credit ${credit.credit_code} created for business ${businessId}`);
    return credit;
  }

  async listCredits(businessId, query) {
    const { page, limit, status, credit_type, connected_party_type } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await creditRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      status,
      credit_type,
      connected_party_type,
    });

    return {
      credits: rows,
      summary: await creditRepository.summary(businessId),
      meta: { total: count, page, limit },
    };
  }

  /**
   * The Complex Payment Orchestrator (Must hit Credit logic + Ledger logic synchronously)
   */
  async processPayment(creditUuid, businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      // 1. Log Payment into the Credit System natively
      const paymentPayload = {
        amount: payload.amount,
        payment_code: payload.payment_code || `CR-PAY-${Date.now()}`,
        remarks: payload.remarks || '',
        created_by: userId,
      };

      const paymentRecord = await creditProcessor.processPayment(
        creditUuid,
        businessId,
        paymentPayload,
        t,
      );

      // 2. Fetch credit to determine transaction direction
      const credit = await creditRepository.findByUuidAndBusinessLock(creditUuid, businessId, t);

      // If we are paying off a payable (owed money), money leaves the bank -> debit/out
      // If we are getting paid on a receivable (owed to us), money enters the bank -> credit/in
      const isBank = payload.ledger_type === 'bank';
      let direction;

      if (credit.credit_type === 'payable') {
        direction = isBank ? 'debit' : 'out';
      } else {
        direction = isBank ? 'credit' : 'in';
      }

      // 3. Bind to the correct Ledger processing pipe with standard parameters
      if (isBank) {
        if (!payload.bank_uuid)
          throw ApiError.badRequest('bank_uuid is required for Bank ledger payments.');

        const bankPayload = {
          transaction_code: uniqueRef('BX-CR'),
          transaction_type: direction,
          amount: payload.amount,
          reference_type: 'credit_payment',
          reference_uuid: paymentRecord.uuid,
          reason: `Payment against Credit ${credit.credit_code}`,
          created_by: userId,
        };
        await bankProcessor.processTransaction(payload.bank_uuid, businessId, bankPayload, t);
      } else {
        // Cash context
        const cashPayload = {
          transaction_code: uniqueRef('CX-CR'),
          transaction_type: direction,
          amount: payload.amount,
          connected_party_type: credit.connected_party_type,
          connected_party_uuid: credit.connected_party_uuid,
          branch_id: credit.branch_id,
          reason: `Cash payment against Credit ${credit.credit_code}`,
          created_by: userId,
        };
        await cashProcessor.processCashTransaction(businessId, cashPayload, t);
      }

      await t.commit();
      logger.info(`Successfully orchestrated payment for Credit ${creditUuid}`);
      return paymentRecord;
    } catch (e) {
      await t.rollback();
      logger.error(`Orchestrating Credit Payment failed: ${e.message}`);
      throw e;
    }
  }
}

module.exports = new CreditService();
