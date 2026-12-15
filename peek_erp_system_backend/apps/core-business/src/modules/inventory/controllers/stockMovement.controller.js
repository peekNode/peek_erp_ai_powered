const stockMovementService = require('../services/stockMovement.service');
const ApiResponse = require('../../../utils/ApiResponse');
const inventoryValidator = require('../validators/inventory.validator');
const ApiError = require('../../../utils/ApiError');

class StockMovementController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = inventoryValidator.createStockMovementSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      await stockMovementService.recordMovement(business_id, user_uuid, value);

      return ApiResponse.created(res, 'Stock movement recorded successfully');
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = inventoryValidator.queryStockMovementSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await stockMovementService.listMovements(business_id, value);
      return ApiResponse.success(res, 'Stock movements retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new StockMovementController();
