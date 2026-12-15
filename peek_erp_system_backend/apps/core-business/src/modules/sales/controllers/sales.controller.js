const salesService = require('../services/sales.service');
const ApiResponse = require('../../../utils/ApiResponse');
const salesValidator = require('../validators/sales.validator');
const ApiError = require('../../../utils/ApiError');

class SalesController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;

      const { error, value } = salesValidator.createSaleSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path.join('.'), message: x.message })),
        );
      }

      const sale = await salesService.createSale(business_id, branch_id, user_uuid, value);
      return ApiResponse.created(res, 'Sale completed successfully.', sale);
    } catch (err) {
      next(err);
    }
  }

  async saveDraft(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;

      const { error, value } = salesValidator.saveDraftSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path.join('.'), message: x.message })),
        );
      }

      const sale = await salesService.saveDraft(business_id, branch_id, user_uuid, value);
      return ApiResponse.created(res, 'Draft saved successfully.', sale);
    } catch (err) {
      next(err);
    }
  }

  async completeDraft(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;
      const { id } = req.params;

      const { error, value } = salesValidator.completeDraftSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path.join('.'), message: x.message })),
        );
      }

      const sale = await salesService.completeDraft(id, business_id, branch_id, user_uuid, value);
      return ApiResponse.success(res, 'Draft completed successfully.', sale);
    } catch (err) {
      next(err);
    }
  }

  async cancel(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      await salesService.cancelSale(id, business_id);
      return ApiResponse.success(res, 'Sale cancelled.');
    } catch (err) {
      next(err);
    }
  }

  async getCheckoutQueue(req, res, next) {
    try {
      const { business_id, branch_id } = req.user;
      const queue = await salesService.getCheckoutQueue(business_id, branch_id);
      return ApiResponse.success(res, 'Checkout queue retrieved.', queue);
    } catch (err) {
      next(err);
    }
  }

  async checkout(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;
      const { id } = req.params;
      await salesService.checkoutSale(id, business_id, branch_id, user_uuid);
      return ApiResponse.success(res, 'Sale checked out successfully.');
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = salesValidator.querySalesSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await salesService.listSales(business_id, value);
      return ApiResponse.success(res, 'Sales retrieved successfully.', result);
    } catch (err) {
      next(err);
    }
  }

  async createReturn(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;
      const { id } = req.params;

      const { error, value } = salesValidator.createReturnSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path.join('.'), message: x.message })),
        );
      }

      const salesReturn = await salesService.createReturn(
        id,
        business_id,
        branch_id,
        user_uuid,
        value,
      );
      return ApiResponse.created(res, 'Return processed successfully.', salesReturn);
    } catch (err) {
      next(err);
    }
  }

  async getById(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const sale = await salesService.getById(id, business_id);
      return ApiResponse.success(res, 'Sale retrieved successfully.', sale);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new SalesController();
