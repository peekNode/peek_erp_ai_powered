const Joi = require('joi');

const queryAnalyticsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(30),
  branch_id: Joi.string().uuid().optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')).optional(),
});

const overviewSchema = Joi.object({
  branch_id: Joi.string().uuid().optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')).optional(),
});

const recalculateSchema = Joi.object({
  analytics_date: Joi.date().iso().required(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  // We specify range potential via the payload explicitly checking bounds locally iterating
  date_end: Joi.date().iso().min(Joi.ref('analytics_date')).optional(),
});

module.exports = {
  overviewSchema,
  queryAnalyticsSchema,
  recalculateSchema,
};
