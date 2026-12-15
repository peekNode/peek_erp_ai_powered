const chequeService = require('../services/cheque.service');
const ApiResponse = require('../../../utils/ApiResponse');
const financeValidator = require('../validators/finance.validator');
const ApiError = require('../../../utils/ApiError');

class ChequeController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = financeValidator.createChequeSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const cheque = await chequeService.createCheque(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Cheque logged securely', cheque);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = financeValidator.queryChequeSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await chequeService.listCheques(business_id, value);
      return ApiResponse.success(res, 'Cheques retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async setStatus(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      const { error, value } = financeValidator.updateChequeStatusSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const updatedCheque = await chequeService.updateStatus(id, business_id, value);
      return ApiResponse.success(
        res,
        `Cheque status updated to ${value.status} successfully`,
        updatedCheque,
      );
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ChequeController();
