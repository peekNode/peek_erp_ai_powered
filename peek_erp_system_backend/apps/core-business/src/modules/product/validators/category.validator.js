const Joi = require('joi');

const createCategorySchema = Joi.object({
  category_code: Joi.string().max(30).optional().messages({
    'string.base': '"category_code" should be a type of string',
    'string.max': '"category_code" length must be less than or equal to 30 characters long',
  }),
  name: Joi.string().max(150).required().messages({
    'string.base': '"name" should be a type of string',
    'string.max': '"name" length must be less than or equal to 150 characters long',
    'any.required': '"name" is a required field',
  }),
  description: Joi.string().max(255).allow(null, '').optional(),
});

const updateCategorySchema = Joi.object({
  category_code: Joi.string().max(30).optional(),
  name: Joi.string().max(150).optional(),
  description: Joi.string().max(255).allow(null, '').optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

const queryCategorySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().max(100).allow('', null).optional(),
});

module.exports = {
  createCategorySchema,
  updateCategorySchema,
  queryCategorySchema,
};
