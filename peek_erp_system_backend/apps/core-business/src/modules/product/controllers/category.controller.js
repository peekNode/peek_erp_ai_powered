const categoryService = require('../services/category.service');
const ApiResponse = require('../../../utils/ApiResponse');
const categoryValidator = require('../validators/category.validator');
const ApiError = require('../../../utils/ApiError');

class CategoryController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = categoryValidator.createCategorySchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const category = await categoryService.createCategory(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Category created successfully', category);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const category = await categoryService.getCategory(id, business_id);
      return ApiResponse.success(res, 'Category retrieved successfully', category);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = categoryValidator.queryCategorySchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await categoryService.listCategories(business_id, value);
      return ApiResponse.success(res, 'Categories retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      const { error, value } = categoryValidator.updateCategorySchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const category = await categoryService.updateCategory(id, business_id, user_uuid, value);
      return ApiResponse.success(res, 'Category updated successfully', category);
    } catch (err) {
      next(err);
    }
  }

  async delete(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      await categoryService.deleteCategory(id, business_id, user_uuid);
      return ApiResponse.success(res, 'Category deleted successfully');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new CategoryController();
