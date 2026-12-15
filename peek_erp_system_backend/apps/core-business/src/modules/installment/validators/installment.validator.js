const Joi = require('joi');

const upsertPlanSchema = Joi.object({
  product_uuid: Joi.string().uuid().required(),
  purchase_item_uuid: Joi.string().uuid().optional().allow(null),
  base_selling_price: Joi.number().positive().required(),
  down_payment: Joi.number().min(0).required(),
  period_months: Joi.number().integer().min(1).max(360).required(),
  interest_rate: Joi.number().min(0).max(100).optional().default(0),
  monthly_payment: Joi.number().positive().optional(),
});

const recordPaymentSchema = Joi.object({
  payment_method: Joi.string().valid('cash', 'bank').required(),
  bank_uuid: Joi.string()
    .uuid()
    .when('payment_method', {
      is: 'bank',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),
  paid_amount: Joi.number().positive().precision(2).optional(),
});

const previewPaymentSchema = Joi.object({
  amount: Joi.number().positive().precision(2).required(),
});

const calculateSchema = Joi.object({
  principal: Joi.number().positive().required(),
  months: Joi.number().integer().min(1).required(),
  annual_rate: Joi.number().min(0).max(100).optional(),
  monthly_payment: Joi.number().positive().optional(),
}).or('annual_rate', 'monthly_payment');

const queryContractsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid('active', 'completed', 'defaulted', 'cancelled').optional(),
  customer_uuid: Joi.string().uuid().optional(),
  search: Joi.string().trim().max(100).allow('').optional(),
});

module.exports = { upsertPlanSchema, recordPaymentSchema, previewPaymentSchema, calculateSchema, queryContractsSchema };
