const CategoryService = require('../services/category.service');
const ApiResponse = require('../../../utils/ApiResponse');

class CategoryController {
  static async create(req, res, next) {
    try {
      const category = await CategoryService.createCategory(req.body, req.context.userUuid);
      return res.status(201).json(ApiResponse.success(category, 'Category created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const categories = await CategoryService.listCategories();
      return res.json(ApiResponse.success(categories, 'Categories retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getOne(req, res, next) {
    try {
      const category = await CategoryService.getCategory(req.params.uuid);
      return res.json(ApiResponse.success(category, 'Category retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const category = await CategoryService.updateCategory(
        req.params.uuid,
        req.body,
        req.context.userUuid,
      );
      return res.json(ApiResponse.success(category, 'Category updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async delete(req, res, next) {
    try {
      await CategoryService.deleteCategory(req.params.uuid, req.context.userUuid);
      return res.json(ApiResponse.success(null, 'Category deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = CategoryController;
