const Joi = require('joi');

const createSubCategorySchema = Joi.object({
  sub_category_code: Joi.string().max(30).optional(),
  category_uuid: Joi.string().uuid().required(),
  name: Joi.string().max(150).required(),
  description: Joi.string().max(255).allow(null, '').optional(),
});

const updateSubCategorySchema = Joi.object({
  sub_category_code: Joi.string().max(30).optional(),
  category_uuid: Joi.string().uuid().optional(),
  name: Joi.string().max(150).optional(),
  description: Joi.string().max(255).allow(null, '').optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

const querySubCategorySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().max(100).allow('', null).optional(),
  category_uuid: Joi.string().uuid().optional(),
});

module.exports = {
  createSubCategorySchema,
  updateSubCategorySchema,
  querySubCategorySchema,
};
