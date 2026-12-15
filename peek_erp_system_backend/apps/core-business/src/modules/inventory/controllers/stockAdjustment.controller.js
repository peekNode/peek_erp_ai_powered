const stockAdjustmentService = require('../services/stockAdjustment.service');
const ApiResponse = require('../../../utils/ApiResponse');
const inventoryValidator = require('../validators/inventory.validator');
const ApiError = require('../../../utils/ApiError');

class StockAdjustmentController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = inventoryValidator.createStockAdjustmentSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const draft = await stockAdjustmentService.createDraft(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Stock adjustment draft created successfully', draft);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const adjustment = await stockAdjustmentService.getAdjustment(id, business_id);
      return ApiResponse.success(res, 'Stock adjustment retrieved successfully', adjustment);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = inventoryValidator.queryStockAdjustmentSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await stockAdjustmentService.listAdjustments(business_id, value);
      return ApiResponse.success(res, 'Adjustments retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async approve(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      await stockAdjustmentService.approveAdjustment(id, business_id, user_uuid);
      return ApiResponse.success(res, 'Stock adjustment approved and processed successfully');
    } catch (err) {
      next(err);
    }
  }

  async reject(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      await stockAdjustmentService.rejectAdjustment(id, business_id, user_uuid);
      return ApiResponse.success(res, 'Stock adjustment rejected');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new StockAdjustmentController();
