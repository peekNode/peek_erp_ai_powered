const Joi = require('joi');

const createProductSchema = Joi.object({
  product_code: Joi.string().max(30).optional(),
  category_uuid: Joi.string().uuid().required(),
  sub_category_uuid: Joi.string().uuid().allow(null, '').optional(),
  brand_uuid: Joi.string().uuid().allow(null, '').optional(),
  name: Joi.string().max(150).required(),
  sku: Joi.string().max(50).allow(null, '').optional(),
  barcode: Joi.string().max(50).allow(null, '').optional(),
  slug: Joi.string().max(150).allow(null, '').optional(),
  unit: Joi.string().max(30).required(),
  description: Joi.string().allow(null, '').optional(),
  is_expiry_enabled: Joi.boolean().default(false),
  is_warranty_enabled: Joi.boolean().default(false),
  expiry_alert_days: Joi.number().integer().min(0).default(0),
  low_stock_threshold: Joi.number().integer().min(0).default(10),
});

const updateProductSchema = Joi.object({
  product_code: Joi.string().max(30).optional(),
  category_uuid: Joi.string().uuid().optional(),
  sub_category_uuid: Joi.string().uuid().allow(null, '').optional(),
  brand_uuid: Joi.string().uuid().allow(null, '').optional(),
  name: Joi.string().max(150).optional(),
  sku: Joi.string().max(50).allow(null, '').optional(),
  barcode: Joi.string().max(50).allow(null, '').optional(),
  slug: Joi.string().max(150).allow(null, '').optional(),
  unit: Joi.string().max(30).optional(),
  description: Joi.string().allow(null, '').optional(),
  is_expiry_enabled: Joi.boolean().optional(),
  is_warranty_enabled: Joi.boolean().optional(),
  expiry_alert_days: Joi.number().integer().min(0).optional(),
  low_stock_threshold: Joi.number().integer().min(0).optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

const queryProductSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().max(100).allow('', null).optional(),
  category_uuid: Joi.string().uuid().optional(),
  brand_uuid: Joi.string().uuid().optional(),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  queryProductSchema,
};
