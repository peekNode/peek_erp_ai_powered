const returnService = require('../services/return.service');
const ApiResponse = require('../../../utils/ApiResponse');
const salesValidator = require('../validators/sales.validator');
const ApiError = require('../../../utils/ApiError');

class ReturnController {
  async create(req, res, next) {
    try {
      const { user_uuid } = req.user;

      const { error, value } = salesValidator.createReturnSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path.join('.'), message: x.message })),
        );
      }

      const salesReturn = await returnService.createReturn(user_uuid, value);
      return ApiResponse.created(
        res,
        'Return created successfully. Awaiting approval.',
        salesReturn,
      );
    } catch (err) {
      next(err);
    }
  }

  async approve(req, res, next) {
    try {
      const { id } = req.params;
      await returnService.approveReturn(id);
      return ApiResponse.success(
        res,
        'Return approved. Stock reversed, refund processed, analytics updated.',
      );
    } catch (err) {
      next(err);
    }
  }

  async reject(req, res, next) {
    try {
      const { id } = req.params;
      await returnService.rejectReturn(id);
      return ApiResponse.success(res, 'Return rejected. No financial or stock changes applied.');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ReturnController();
