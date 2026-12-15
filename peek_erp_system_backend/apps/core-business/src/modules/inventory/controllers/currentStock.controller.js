const currentStockService = require('../services/currentStock.service');
const ApiResponse = require('../../../utils/ApiResponse');
const inventoryValidator = require('../validators/inventory.validator');
const ApiError = require('../../../utils/ApiError');

class CurrentStockController {
  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = inventoryValidator.queryCurrentStockSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await currentStockService.listStock(business_id, value);
      return ApiResponse.success(res, 'Current stock retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new CurrentStockController();
