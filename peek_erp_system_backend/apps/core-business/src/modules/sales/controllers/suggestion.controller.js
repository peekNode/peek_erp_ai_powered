'use strict';

const Joi = require('joi');
const ApiError = require('../../../utils/ApiError');
const ApiResponse = require('../../../utils/ApiResponse');
const { suggest, saveResults } = require('../../intelligence/suggestions/service');

const ids = Joi.array().items(Joi.string().guid()).max(100);
const productsSchema = ids.min(1);
const resultsSchema = Joi.object({
  sale_uuid: Joi.string().guid().required(),
  added: ids.default([]),
  removed: ids.default([]),
});

const contextOf = (req) => ({
  businessId: req.user.business_id,
  userId: req.user.user_uuid,
  branchId: req.user.branch_id,
});

module.exports = {
  /** GET /sales/suggestions?products=<uuid,uuid>, the product added last at the end */
  async list(req, res, next) {
    try {
      const { value, error } = productsSchema.validate(String(req.query.products || '').split(',').filter(Boolean));
      if (error) throw ApiError.badRequest('Invalid products');
      return ApiResponse.success(res, 'Suggestions', await suggest(contextOf(req), value));
    } catch (err) {
      return next(err);
    }
  },

  async saveResults(req, res, next) {
    try {
      const { value, error } = resultsSchema.validate(req.body);
      if (error) throw ApiError.badRequest(error.message);
      await saveResults(contextOf(req), value);
      return ApiResponse.success(res, 'Saved');
    } catch (err) {
      return next(err);
    }
  },
};
