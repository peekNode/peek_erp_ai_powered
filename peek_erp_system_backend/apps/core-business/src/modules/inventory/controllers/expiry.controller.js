const expiryService = require('../services/expiry.service');
const ApiResponse = require('../../../utils/ApiResponse');
const inventoryValidator = require('../validators/inventory.validator');
const ApiError = require('../../../utils/ApiError');

const check = (schema, data) => {
  const { error, value } = schema.validate(data, { abortEarly: false });
  if (error) {
    throw ApiError.badRequest(
      'Validation failed',
      error.details.map((x) => ({ field: x.path[0], message: x.message })),
    );
  }
  return value;
};
// dates arrive as Date objects from Joi; the service works with YYYY-MM-DD
const day = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);

class ExpiryController {
  async list(req, res, next) {
    try {
      const query = check(inventoryValidator.queryExpirySchema, req.query);
      const result = await expiryService.list(req.user.business_id, query);
      return ApiResponse.success(res, 'Expiry list retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async act(req, res, next) {
    try {
      const value = check(inventoryValidator.expiryActionSchema, req.body);
      const result = await expiryService.act(req.user.business_id, req.user.user_uuid, {
        ...value,
        due_date: day(value.due_date),
        new_expiry_date: day(value.new_expiry_date),
      });
      return ApiResponse.success(res, 'Expiry action recorded', result);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ExpiryController();
