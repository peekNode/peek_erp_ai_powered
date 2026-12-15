const purchaseService = require('../services/purchase.service');
const ApiResponse = require('../../../utils/ApiResponse');
const {
  createPurchaseSchema,
  queryPurchaseSchema,
  completePurchaseSchema,
} = require('../validators/purchase.validator');
const ApiError = require('../../../utils/ApiError');

class PurchaseController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;

      const { error, value } = createPurchaseSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const purchase = await purchaseService.createPurchase(
        business_id,
        branch_id,
        user_uuid,
        value,
      );
      return ApiResponse.created(res, 'Purchase Order successfully generated', purchase);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = queryPurchaseSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await purchaseService.listPurchases(business_id, value);
      return ApiResponse.success(res, 'Purchases retrieved accurately.', result);
    } catch (err) {
      next(err);
    }
  }

  async receiveOrder(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      await purchaseService.markReceived(id, business_id);
      return ApiResponse.success(
        res,
        `Purchase globally received correctly mapping inventory batches locally.`,
      );
    } catch (err) {
      next(err);
    }
  }

  async cancelOrder(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      await purchaseService.cancelPurchase(id, business_id);
      return ApiResponse.success(
        res,
        `Purchase marked cancelled restricting stock interactions uniquely.`,
      );
    } catch (err) {
      next(err);
    }
  }

  async completeOrder(req, res, next) {
    try {
      const { user_uuid, business_id, branch_id } = req.user;
      const { id } = req.params;

      const { error, value } = completePurchaseSchema.validate(req.body, { abortEarly: false });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await purchaseService.completePurchase(
        id,
        business_id,
        branch_id,
        user_uuid,
        value,
      );
      return ApiResponse.success(
        res,
        'Purchase completed and payment recorded successfully.',
        result,
      );
    } catch (err) {
      next(err);
    }
  }

  async getOne(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;
      const purchase = await purchaseService.getPurchase(id, business_id);
      return ApiResponse.success(res, 'Purchase retrieved.', purchase);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new PurchaseController();
