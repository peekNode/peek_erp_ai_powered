const analyticsService = require('../services/analytics.service');
const advancedService = require('../services/analytics.advanced.service');
const ApiResponse = require('../../../utils/ApiResponse');
const analyticsValidator = require('../validators/analytics.validator');
const ApiError = require('../../../utils/ApiError');

const parseCommonQuery = (query) => ({
  startDate: query.start_date || null,
  endDate: query.end_date || null,
  branchId: query.branch_id || null,
  groupBy: query.group_by || 'day',
  limit: parseInt(query.limit) || 10,
});

class AnalyticsController {
  async overview(req, res, next) {
    try {
      const { error, value } = analyticsValidator.overviewSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }
      const result = await analyticsService.getOverview(req.user.business_id, value);
      return ApiResponse.success(res, 'Analytics overview retrieved', result);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = analyticsValidator.queryAnalyticsSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await analyticsService.listAnalytics(business_id, value);
      return ApiResponse.success(res, 'Daily analytics retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async recalculate(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = analyticsValidator.recalculateSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await analyticsService.fullRecalculate(
        business_id,
        value.branch_id,
        value.analytics_date,
        user_uuid,
      );
      return ApiResponse.success(res, 'Analytics recalculated successfully.', result);
    } catch (err) {
      next(err);
    }
  }

  async setStatusFinalized(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      await analyticsService.finalize(id, business_id);
      return ApiResponse.success(res, 'Analytics marked as finalized.');
    } catch (err) {
      next(err);
    }
  }

  async setStatusLocked(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      await analyticsService.lock(id, business_id);
      return ApiResponse.success(res, 'Analytics locked successfully.');
    } catch (err) {
      next(err);
    }
  }

  // ─── Advanced Analytics Endpoints ────────────────────────────────────────

  async salesAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getSalesAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Sales analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async inventoryAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getInventoryAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Inventory analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async customerAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getCustomerAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Customer analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async profitAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getProfitAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Profit analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async supplierAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getSupplierAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Supplier analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async basketAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getBasketAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Basket analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async transactionAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getTransactionAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Transaction analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async discountAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getDiscountAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Discount analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async demandForecast(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getDemandForecast(business_id, {
        branchId: req.query.branch_id || null,
        productId: req.query.product_id || null,
      });
      return ApiResponse.success(res, 'Demand forecast retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async timeAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getTimeAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Time-based analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async pricingAnalysis(req, res, next) {
    try {
      const { business_id } = req.user;
      const result = await advancedService.getPricingAnalysis(
        business_id,
        parseCommonQuery(req.query),
      );
      return ApiResponse.success(res, 'Pricing analysis retrieved.', result);
    } catch (err) {
      next(err);
    }
  }

  async topProducts(req, res, next) {
    try {
      const { business_id } = req.user;
      const { startDate, endDate, branchId, limit } = parseCommonQuery(req.query);
      const repo = require('../repositories/analytics.advanced.repository');
      const data = await repo.getTopProducts(business_id, { startDate, endDate, branchId, limit });
      return ApiResponse.success(
        res,
        'Top products retrieved.',
        data.map((p) => ({
          product_id: p.product_id,
          name: p.name,
          sku: p.sku,
          category: p.category,
          quantity_sold: Number(p.quantity_sold),
          revenue: Number(p.revenue),
          avg_price: Number(p.avg_price),
        })),
      );
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new AnalyticsController();
