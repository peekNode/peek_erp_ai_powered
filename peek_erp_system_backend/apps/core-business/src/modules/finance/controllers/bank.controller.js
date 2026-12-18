const bankService = require('../services/bank.service');
const ApiResponse = require('../../../utils/ApiResponse');
const financeValidator = require('../validators/finance.validator');
const ApiError = require('../../../utils/ApiError');

/** Balances and full numbers only for people who may read accounts, not only pick one */
function canReadAccounts(req) {
  let granted = [];
  try {
    granted = JSON.parse(req.headers['x-user-permissions'] || '[]');
  } catch (_e) {
    granted = [];
  }
  if (!Array.isArray(granted)) return false;
  const set = new Set(granted.map((c) => String(c).toUpperCase()));
  return set.has('BACKEND:FINANCE:ACCOUNT:READ') || set.has('FINANCE:ACCOUNT:READ');
}

class BankController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = financeValidator.createBankSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const bank = await bankService.createBank(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Bank account created successfully', bank);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = financeValidator.queryBankSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await bankService.listBanks(business_id, value, canReadAccounts(req));
      return ApiResponse.success(res, 'Bank accounts retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async toggleStatus(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;
      const { is_active } = req.body;

      if (typeof is_active !== 'boolean') throw ApiError.badRequest('is_active must be a boolean');

      await bankService.setBankStatus(id, business_id, is_active);
      return ApiResponse.success(res, `Bank status updated to ${is_active}`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new BankController();
module.exports.canReadAccounts = canReadAccounts;
