const bankProcessor = require('../processors/bank.processor');
const cashProcessor = require('../processors/cash.processor');
const bankTransactionRepository = require('../repositories/bankTransaction.repository');
const cashTransactionRepository = require('../repositories/cashTransaction.repository');
const creditRepository = require('../repositories/credit.repository');
const chequeRepository = require('../repositories/cheque.repository');
const { sequelize, Bank, BankTransaction, CashTransaction } = require('../../../models');
const { branchScopeWhere } = require('../../../utils/requestContext');
const { uniqueRef } = require('../../../utils/uniqueRef');
const logger = require('../../../globals/logger');

class TransactionService {
  /**
   * Universal orchestration point for creating validated transactions into either cache-pool or absolute bank balances.
   */
  async processBankTransaction(businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const txPayload = {
        ...payload,
        created_by: userId,
        transaction_code: payload.transaction_code || uniqueRef('BNK'),
      };

      const result = await bankProcessor.processTransaction(
        payload.bank_uuid,
        businessId,
        txPayload,
        t,
      );
      await t.commit();
      return result;
    } catch (e) {
      await t.rollback();
      logger.error(`Bank Transaction Orchestration failed: ${e.message}`);
      throw e;
    }
  }

  async processCashTransaction(businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const txPayload = {
        ...payload,
        created_by: userId,
        transaction_code: payload.transaction_code || uniqueRef('CSH'),
      };

      const result = await cashProcessor.processCashTransaction(businessId, txPayload, t);
      await t.commit();
      return result;
    } catch (e) {
      await t.rollback();
      logger.error(`Cash Transaction Orchestration failed: ${e.message}`);
      throw e;
    }
  }

  /* List operations can bypass the processors safely */
  async listBankTransactions(businessId, query) {
    const { page, limit, bank_uuid, transaction_type } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await bankTransactionRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      bank_uuid,
      transaction_type,
    });

    return { transactions: rows, meta: { total: count, page, limit } };
  }

  async listCashTransactions(businessId, query) {
    const { page, limit, connected_party_type, transaction_type } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await cashTransactionRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      connected_party_type,
      transaction_type,
    });

    const summary = await cashTransactionRepository.getTotals(businessId);
    const total_cash_available = Math.round((summary.total_in - summary.total_out) * 100) / 100;

    return {
      transactions: rows,
      total_cash_available,
      summary,
      meta: { total: count, page, limit },
    };
  }

  async getOverview(businessId) {
    // Branch managers only see the figures of their own branch(es)
    const scope = { business_id: businessId, ...branchScopeWhere() };
    const [totalBankBalance, cash, credits, cheques, recentCash, recentBank] = await Promise.all([
      Bank.sum('current_balance', { where: { business_id: businessId, is_active: true } }),
      cashTransactionRepository.getTotals(businessId),
      creditRepository.summary(businessId),
      chequeRepository.summary(businessId),
      CashTransaction.findAll({ where: scope, order: [['created_at', 'DESC']], limit: 5 }),
      BankTransaction.findAll({
        where: scope,
        include: [{ model: Bank, as: 'bank', attributes: ['uuid', 'bank_name', 'account_number'] }],
        order: [['created_at', 'DESC']],
        limit: 5,
      }),
    ]);

    return {
      total_bank_balance: Number(totalBankBalance) || 0,
      total_cash_balance: Math.round((cash.total_in - cash.total_out) * 100) / 100,
      total_cash_in: cash.total_in,
      total_cash_out: cash.total_out,
      active_credits: { count: credits.count, total_amount: credits.outstanding },
      overdue_credits: { count: credits.overdue_count, total_amount: credits.overdue },
      pending_cheques: {
        count: cheques.issued?.count || 0,
        total_amount: cheques.issued?.amount || 0,
      },
      recent_cash: recentCash,
      recent_bank: recentBank,
    };
  }
}

module.exports = new TransactionService();
