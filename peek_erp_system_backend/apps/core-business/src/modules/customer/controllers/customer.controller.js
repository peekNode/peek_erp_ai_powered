const customerService = require('../services/customer.service');
const ApiResponse = require('../../../utils/ApiResponse');
const customerValidator = require('../validators/customer.validator');
const ApiError = require('../../../utils/ApiError');

class CustomerController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;

      const { error, value } = customerValidator.createCustomerSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const customer = await customerService.createCustomerWithLoyalty(
        business_id,
        user_uuid,
        value,
      );
      return ApiResponse.created(
        res,
        'Customer and initial loyalty balance created successfully',
        customer,
      );
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = customerValidator.queryCustomerSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Invalid query parameters',
          error.details.map((x) => x.message),
        );
      }

      const result = await customerService.listCustomers(business_id, value);
      return ApiResponse.success(res, 'Customers retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async get(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const customer = await customerService.getCustomer(id, business_id);
      return ApiResponse.success(res, 'Customer record retrieved', customer);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      const { error, value } = customerValidator.updateCustomerSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      await customerService.updateCustomer(id, business_id, value);
      return ApiResponse.success(res, `Customer configurations updated successfully`);
    } catch (err) {
      next(err);
    }
  }

  async delete(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params;

      await customerService.deleteCustomer(id, business_id);
      return ApiResponse.success(res, `Customer soft deleted accurately`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new CustomerController();
