const productService = require('../services/product.service');
const ApiResponse = require('../../../utils/ApiResponse');
const productValidator = require('../validators/product.validator');
const ApiError = require('../../../utils/ApiError');

class ProductController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = productValidator.createProductSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const product = await productService.createProduct(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Product created successfully', product);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const product = await productService.getProduct(id, business_id);
      return ApiResponse.success(res, 'Product retrieved successfully', product);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = productValidator.queryProductSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await productService.listProducts(business_id, value);
      return ApiResponse.success(res, 'Products retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      const { error, value } = productValidator.updateProductSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const product = await productService.updateProduct(id, business_id, user_uuid, value);
      return ApiResponse.success(res, 'Product updated successfully', product);
    } catch (err) {
      next(err);
    }
  }

  async delete(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { id } = req.params;

      await productService.deleteProduct(id, business_id, user_uuid);
      return ApiResponse.success(res, 'Product deleted successfully');
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ProductController();
