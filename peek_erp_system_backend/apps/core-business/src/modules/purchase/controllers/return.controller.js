const returnService = require('../services/return.service');
const ApiResponse = require('../../../utils/ApiResponse');
const purchaseValidator = require('../validators/purchase.validator');
const ApiError = require('../../../utils/ApiError');

class ReturnController {
  async constructPendingReturn(req, res, next) {
    try {
      const { user_uuid } = req.user;

      const { error, value } = purchaseValidator.createReturnSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const returnObj = await returnService.appendPendingReturn(user_uuid, value);
      return ApiResponse.created(
        res,
        'Return drafted successfully awaiting manual Approval hook.',
        returnObj,
      );
    } catch (err) {
      next(err);
    }
  }

  async hitApproval(req, res, next) {
    try {
      const { id } = req.params;

      await returnService.hitApproval(id, req.user.business_id);
      return ApiResponse.success(
        res,
        `Return securely Approved dropping nested stocks iteratively.`,
      );
    } catch (err) {
      next(err);
    }
  }

  async hitRejection(req, res, next) {
    try {
      const { id } = req.params;

      await returnService.hitRejection(id);
      return ApiResponse.success(res, `Return Rejected locking states identically.`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ReturnController();
