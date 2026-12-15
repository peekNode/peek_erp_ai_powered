const brandService = require('../services/brand.service');
const ApiResponse = require('../../../utils/ApiResponse');
const brandValidator = require('../validators/brand.validator');
const ApiError = require('../../../utils/ApiError');

class BrandController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = brandValidator.createBrandSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const brand = await brandService.createBrand(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Brand created successfully', brand);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const brand = await brandService.getBrand(id, business_id);
      return ApiResponse.success(res, 'Brand retrieved successfully', brand);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = brandValidator.queryBrandSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await brandService.listBrands(business_id, value);
      return ApiResponse.success(res, 'Brands retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      const { error, value } = brandValidator.updateBrandSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const brand = await brandService.updateBrand(id, business_id, user_uuid, value);
      return ApiResponse.success(res, 'Brand updated successfully', brand);
    } catch (err) {
      next(err);
    }
  }

  async delete(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      await brandService.deleteBrand(id, business_id, user_uuid);
      return ApiResponse.success(res, 'Brand deleted successfully');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new BrandController();
