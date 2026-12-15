const supplierService = require('../services/supplier.service');
const ApiResponse = require('../../../utils/ApiResponse');
const supplierValidator = require('../validators/supplier.validator');
const ApiError = require('../../../utils/ApiError');

class SupplierController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = supplierValidator.createSupplierSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const supplier = await supplierService.createSupplier(business_id, user_uuid, value);
      return ApiResponse.created(res, 'Supplier profile initialized', supplier);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = supplierValidator.querySupplierSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await supplierService.listSuppliers(business_id, value);
      return ApiResponse.success(res, 'Suppliers retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const supplier = await supplierService.getSupplier(id, business_id);
      return ApiResponse.success(res, 'Supplier record retrieved', supplier);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const { error, value } = supplierValidator.updateSupplierSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      await supplierService.updateSupplier(id, business_id, value);
      return ApiResponse.success(res, `Supplier configurations updated successfully`);
    } catch (err) {
      next(err);
    }
  }

  async setStatus(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const { error, value } = supplierValidator.setStatusSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      await supplierService.setStatus(id, business_id, value.status);
      return ApiResponse.success(res, `Supplier toggled to ${value.status} safely.`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new SupplierController();
