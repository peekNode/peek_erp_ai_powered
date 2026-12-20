const Joi = require('joi');

const line = {
  quantity: Joi.number().positive().min(0.001).max(99999999).precision(3).required(),
  selling_price: Joi.number().positive().max(1e12).precision(2).required(),
  discount_per_unit: Joi.number().min(0).max(Joi.ref('selling_price')).precision(2).default(0),
};

const createQuotationSchema = Joi.object({
  customer_uuid: Joi.string().uuid().optional().allow(null, ''),
  customer_name: Joi.string().trim().max(150).optional().allow(null, ''),
  valid_until: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  notes: Joi.string().trim().max(500).optional().allow(null, ''),
  with_signature: Joi.boolean().default(false),
  items: Joi.array()
    .items(Joi.object({ stock_uuid: Joi.string().uuid().required(), ...line }))
    .max(300)
    .default([]),
  non_stock_items: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().trim().min(2).max(255).required(),
        unit: Joi.string().max(50).optional().allow(null, ''),
        cost_per_unit: Joi.number().min(0).default(0),
        ...line,
      }),
    )
    .max(300)
    .default([]),
}).custom((value, helpers) =>
  value.items.length + value.non_stock_items.length ? value : helpers.error('any.invalid'),
);

const listQuotationsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid('open', 'converted', 'cancelled').optional().allow(''),
  search: Joi.string().trim().max(100).optional().allow(''),
});

module.exports = { createQuotationSchema, listQuotationsSchema };
