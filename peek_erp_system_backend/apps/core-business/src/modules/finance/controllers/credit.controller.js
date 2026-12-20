const creditService = require('../services/credit.service');
const ApiResponse = require('../../../utils/ApiResponse');
const financeValidator = require('../validators/finance.validator');
const ApiError = require('../../../utils/ApiError');

class CreditController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = financeValidator.createCreditSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const credit = await creditService.createCredit(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Credit created successfully', credit);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = financeValidator.queryCreditSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await creditService.listCredits(business_id, value);
      return ApiResponse.success(res, 'Credits retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async processPayment(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      const { error, value } = financeValidator.creditPaymentSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const payment = await creditService.processPayment(id, business_id, user_uuid, value);
      return ApiResponse.success(
        res,
        'Credit payment securely processed and matched to ledger',
        payment,
      );
    } catch (err) {
      next(err);
    }
  }

  /** GET /party/:partyType/:partyUuid: a customer's or supplier's credits and payments */
  async party(req, res, next) {
    try {
      const { business_id } = req.user;
      const { error, value } = financeValidator.partyParamsSchema.validate(req.params);
      if (error) throw ApiError.badRequest(error.details[0].message);
      const result = await creditService.getParty(business_id, value.partyType, value.partyUuid);
      return ApiResponse.success(res, 'Party credits retrieved', result);
    } catch (err) {
      next(err);
    }
  }

  /** POST /party/:partyType/:partyUuid/payments: one payment spread over the open credits */
  async payParty(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const params = financeValidator.partyParamsSchema.validate(req.params);
      if (params.error) throw ApiError.badRequest(params.error.details[0].message);
      const { error, value } = financeValidator.partyPaymentSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path.join('.'), message: x.message })),
        );
      }
      const result = await creditService.payParty(
        business_id,
        user_uuid,
        params.value.partyType,
        params.value.partyUuid,
        value,
      );
      return ApiResponse.success(res, 'Payment recorded', result);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new CreditController();
