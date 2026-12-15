const quotationService = require('../services/quotation.service');
const { createQuotationSchema, listQuotationsSchema } = require('../validators/quotation.validator');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');

const validate = (schema, data) => {
  const { error, value } = schema.validate(data, { abortEarly: false });
  if (!error) return value;
  throw ApiError.badRequest(
    'Validation failed',
    error.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
  );
};

// Express 5 passes a rejected promise on to the error handler
module.exports = {
  async create(req, res) {
    const { business_id: businessId, branch_id: branchId, user_uuid: userId } = req.user;
    const value = validate(createQuotationSchema, req.body);
    const quotation = await quotationService.create(businessId, branchId, userId, value);
    return ApiResponse.created(res, 'Quotation saved.', quotation);
  },

  async list(req, res) {
    const value = validate(listQuotationsSchema, req.query);
    return ApiResponse.success(res, 'Quotations', await quotationService.list(req.user.business_id, value));
  },

  async getById(req, res) {
    const quotation = await quotationService.getById(req.params.id, req.user.business_id);
    return ApiResponse.success(res, 'Quotation', quotation);
  },

  async cancel(req, res) {
    await quotationService.cancel(req.params.id, req.user.business_id);
    return ApiResponse.success(res, 'Quotation cancelled.');
  },
};
