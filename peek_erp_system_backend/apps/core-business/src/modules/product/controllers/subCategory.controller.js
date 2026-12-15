const subCategoryService = require('../services/subCategory.service');
const ApiResponse = require('../../../utils/ApiResponse');
const subCategoryValidator = require('../validators/subCategory.validator');
const ApiError = require('../../../utils/ApiError');

class SubCategoryController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = subCategoryValidator.createSubCategorySchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const subCategory = await subCategoryService.createSubCategory(business_id, user_uuid, value);
      return ApiResponse.created(res, 'SubCategory created successfully', subCategory);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const subCategory = await subCategoryService.getSubCategory(id, business_id);
      return ApiResponse.success(res, 'SubCategory retrieved successfully', subCategory);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = subCategoryValidator.querySubCategorySchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await subCategoryService.listSubCategories(business_id, value);
      return ApiResponse.success(res, 'SubCategories retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      const { error, value } = subCategoryValidator.updateSubCategorySchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const subCategory = await subCategoryService.updateSubCategory(
        id,
        business_id,
        user_uuid,
        value,
      );
      return ApiResponse.success(res, 'SubCategory updated successfully', subCategory);
    } catch (err) {
      next(err);
    }
  }

  async delete(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      await subCategoryService.deleteSubCategory(id, business_id, user_uuid);
      return ApiResponse.success(res, 'SubCategory deleted successfully');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new SubCategoryController();
