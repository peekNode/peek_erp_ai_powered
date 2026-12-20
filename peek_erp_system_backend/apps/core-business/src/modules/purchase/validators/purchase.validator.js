const Joi = require('joi');

const installmentPlanSchema = Joi.object({
  down_payment: Joi.number().min(0).required(),
  period_months: Joi.number().integer().min(1).max(360).required(),
  interest_rate: Joi.number().min(0).max(100).optional().default(0),
  monthly_payment: Joi.number().positive().optional(),
});

const purchaseItemSchema = Joi.object({
  purchase_item_code: Joi.string().max(30).optional(),
  stock_uuid: Joi.string().uuid().required(),
  quantity: Joi.number().positive().min(0.001).required(),
  purchase_price: Joi.number().positive().required(),
  price_code: Joi.string().max(50).optional().allow(null, ''),
  selling_price: Joi.number().min(0).required(),
  min_price: Joi.number().min(0).optional(),
  last_price: Joi.number().min(0).optional(),
  discount_per_item: Joi.number().min(0).optional(),
  expiry_date: Joi.date().iso().optional().allow(null),
  installment_plan: installmentPlanSchema.optional().allow(null),
});

const createPurchaseSchema = Joi.object({
  purchase_no: Joi.string().max(30).optional(),
  supplier_uuid: Joi.string().uuid().required(),
  total_discount: Joi.number().min(0).optional(),
  purchased_at: Joi.date().iso().optional(),
  status: Joi.string().valid('draft', 'ordered').optional(),
  items: Joi.array().items(purchaseItemSchema).min(1).required(),
});

const queryPurchaseSchema = Joi.object({
  search: Joi.string().trim().max(100).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  supplier_uuid: Joi.string().uuid().optional(),
  status: Joi.string()
    .valid('draft', 'ordered', 'received', 'cancelled', 'returned', 'partially_returned')
    .optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')).optional(),
});

const purchaseReturnItemSchema = Joi.object({
  purchase_return_item_id: Joi.string().max(30).optional(),
  product_id: Joi.string().uuid().required(),
  quantity: Joi.number().positive().min(0.001).required(),
  unit_cost: Joi.number().positive().required(),
  condition_status: Joi.string().valid('good', 'damaged', 'expired', 'defective').required(),
});

const createReturnSchema = Joi.object({
  purchase_return_id: Joi.string().max(30).required(),
  purchase_uuid: Joi.string().uuid().required(),
  supplier_uuid: Joi.string().uuid().required(),
  return_date: Joi.date().iso().optional(),
  reason: Joi.string().max(255).min(3).required(),
  items: Joi.array().items(purchaseReturnItemSchema).min(1).required(),
});

// Schema for atomically completing (receive + pay) an existing purchase
const completePurchaseSchema = Joi.object({
  payment_type: Joi.string().valid('cash', 'bank', 'credit', 'cheque').required(),
  amount: Joi.number().positive().required(),
  // Bank
  bank_uuid: Joi.string()
    .uuid()
    .when('payment_type', {
      is: Joi.valid('bank', 'cheque'),
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),
  // Credit / Cheque due date
  due_date: Joi.date()
    .iso()
    .when('payment_type', {
      is: Joi.valid('credit'),
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),
  // Cheque-specific
  cheque_no: Joi.string()
    .max(30)
    .when('payment_type', {
      is: 'cheque',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),
  issued_date: Joi.date()
    .iso()
    .when('payment_type', {
      is: 'cheque',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),
  // Credit bill paid in part now
  paid_now: Joi.number().min(0).precision(2).optional().allow(null),
  paid_now_method: Joi.string().valid('cash', 'bank').optional().default('cash'),
  // Optional details
  reason: Joi.string().max(255).optional().allow(null, ''),
  reference_no: Joi.string().max(50).optional().allow(null, ''),
});

module.exports = {
  createPurchaseSchema,
  queryPurchaseSchema,
  createReturnSchema,
  completePurchaseSchema,
};
