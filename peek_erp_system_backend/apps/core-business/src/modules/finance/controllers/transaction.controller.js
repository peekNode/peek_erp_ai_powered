const transactionService = require('../services/transaction.service');
const ApiResponse = require('../../../utils/ApiResponse');
const financeValidator = require('../validators/finance.validator');
const ApiError = require('../../../utils/ApiError');

class TransactionController {
  async processBank(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = financeValidator.createBankTransactionSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const tx = await transactionService.processBankTransaction(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Bank transaction created securely', tx);
    } catch (err) {
      next(err);
    }
  }

  async processCash(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = financeValidator.createCashTransactionSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const tx = await transactionService.processCashTransaction(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Cash transaction created securely', tx);
    } catch (err) {
      next(err);
    }
  }

  async listBankEntries(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = financeValidator.queryBankTransactionSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await transactionService.listBankTransactions(business_id, value);
      return ApiResponse.success(res, 'Bank transactions retrieved', result);
    } catch (err) {
      next(err);
    }
  }

  async listCashEntries(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = financeValidator.queryCashTransactionSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await transactionService.listCashTransactions(business_id, value);
      return ApiResponse.success(res, 'Cash transactions retrieved', result);
    } catch (err) {
      next(err);
    }
  }

  async getOverview(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await transactionService.getOverview(business_id);
      return ApiResponse.success(res, 'Finance overview retrieved', result);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new TransactionController();
