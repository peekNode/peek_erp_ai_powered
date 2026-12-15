const loyaltyService = require('../services/loyalty.service');
const ApiResponse = require('../../../utils/ApiResponse');
const customerValidator = require('../validators/customer.validator');
const ApiError = require('../../../utils/ApiError');

class LoyaltyController {
  async earnPoints(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { customer_uuid } = req.params;

      const { error, value } = customerValidator.pointsSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const tx = await loyaltyService.appendPoints(customer_uuid, business_id, user_uuid, {
        ...value,
        transaction_type: 'earn',
      });
      return ApiResponse.created(res, 'Points earned successfully', tx);
    } catch (err) {
      next(err);
    }
  }

  async redeemPoints(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { customer_uuid } = req.params;

      const { error, value } = customerValidator.pointsSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const tx = await loyaltyService.appendPoints(customer_uuid, business_id, user_uuid, {
        ...value,
        transaction_type: 'redeem',
      });
      return ApiResponse.created(res, 'Points redeemed securely', tx);
    } catch (err) {
      next(err);
    }
  }

  async getBalance(req, res, next) {
    try {
      const { business_id } = req.user;
      const { customer_uuid } = req.params;

      const loyalty = await loyaltyService.getCustomerLoyalty(customer_uuid, business_id);
      return ApiResponse.success(res, 'Loyalty balance retrieved', loyalty);
    } catch (err) {
      next(err);
    }
  }

  async getHistory(req, res, next) {
    try {
      const { business_id } = req.user;
      const { customer_uuid } = req.params;

      const { error, value } = customerValidator.queryLoyaltyHistorySchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const history = await loyaltyService.listHistoryByCustomer(customer_uuid, business_id, value);
      return ApiResponse.success(res, 'History loaded', history);
    } catch (err) {
      next(err);
    }
  }

  async getSummary(req, res, next) {
    try {
      const { business_id } = req.user;

      const summary = await loyaltyService.getLoyaltySummary(business_id);
      return ApiResponse.success(res, 'Loyalty metrics summarized uniformly', summary);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new LoyaltyController();
