const Joi = require('joi');

const createCustomerSchema = Joi.object({
  customer_code: Joi.string().max(30).optional(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  name: Joi.string().max(150).required(),
  phone: Joi.string().max(20).optional().allow(null, ''),
  email: Joi.string().email().max(150).optional().allow(null, ''),
  address: Joi.string().max(255).optional().allow(null, ''),
  badge: Joi.string().max(30).optional().allow(null, ''),
});

const updateCustomerSchema = Joi.object({
  name: Joi.string().max(150),
  phone: Joi.string().max(20).allow(null, ''),
  email: Joi.string().email().max(150).allow(null, ''),
  address: Joi.string().max(255).allow(null, ''),
  badge: Joi.string().max(30).allow(null, ''),
}).min(1);

const queryCustomerSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().max(50).optional().allow(''),
});

const pointsSchema = Joi.object({
  points: Joi.number().integer().positive().required(),
  reason: Joi.string().max(255).required(),
  history_code: Joi.string().max(30).optional(),
});

const queryLoyaltyHistorySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  transaction_type: Joi.string().valid('earn', 'redeem').optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')).optional(),
});

module.exports = {
  createCustomerSchema,
  updateCustomerSchema,
  queryCustomerSchema,
  pointsSchema,
  queryLoyaltyHistorySchema,
};
