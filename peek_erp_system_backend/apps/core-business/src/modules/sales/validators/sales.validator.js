const Joi = require('joi');

// ── Installment info attached to a sale item ──────────────────────────────────
const saleItemInstallmentSchema = Joi.object({
  plan_uuid: Joi.string().uuid().optional().allow(null),
  full_selling_price: Joi.number().positive().required(),
  down_payment: Joi.number().min(0).required(),
  period_months: Joi.number().integer().min(1).max(360).required(),
  interest_rate: Joi.number().min(0).max(100).optional().default(0),
  monthly_payment: Joi.number().positive().optional(),
});

// ── Sales Item ────────────────────────────────────────────────────────────────
const salesItemSchema = Joi.object({
  sales_item_code: Joi.string().max(30).optional(),
  stock_uuid: Joi.string().uuid().required(),
  product_uuid: Joi.string().uuid().optional().allow(null, ''),
  quantity: Joi.number().positive().min(0.001).required(),
  selling_price: Joi.number().positive().required(),
  discount_per_unit: Joi.number().min(0).default(0),
  use_installment: Joi.boolean().optional().default(false),
  installment: saleItemInstallmentSchema.optional().allow(null),
});

// ── Non-stock Sales Item (manual line) ───────────────────────────────────────
const nonStockSalesItemSchema = Joi.object({
  name: Joi.string().max(255).min(2).required(),
  unit: Joi.string().max(50).optional().allow(null, ''),
  quantity: Joi.number().positive().min(0.001).required(),
  cost_per_unit: Joi.number().min(0).required(),
  selling_price: Joi.number().positive().required(),
  discount_per_unit: Joi.number().min(0).default(0),
});

function requireAtLeastOneLine(value, helpers) {
  const items = Array.isArray(value.items) ? value.items : [];
  const nonStock = Array.isArray(value.non_stock_items) ? value.non_stock_items : [];
  if (items.length === 0 && nonStock.length === 0) {
    return helpers.error('any.custom', {
      message: 'At least one item is required (items or non_stock_items).',
    });
  }
  return value;
}

// ── Create / Complete Sale (atomic) ──────────────────────────────────────────
const createSaleSchema = Joi.object({
  sales_no: Joi.string().max(30).optional().allow(null, ''), // auto-generated if omitted
  customer_uuid: Joi.string().uuid().optional().allow(null, ''),
  payment_method: Joi.string().valid('cash', 'bank', 'credit', 'cheque').required(),

  // Bank / Cheque — required when payment_method is 'bank' or 'cheque'
  bank_uuid: Joi.string()
    .uuid()
    .when('payment_method', {
      is: Joi.valid('bank', 'cheque'),
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    }),

  // Credit — required when payment_method is 'credit'
  due_date: Joi.date()
    .iso()
    .when('payment_method', {
      is: 'credit',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),

  // Credit bill paid in part at the counter
  paid_now: Joi.number().min(0).precision(2).optional().allow(null),
  paid_now_method: Joi.string().valid('cash', 'bank').optional().default('cash'),

  // Cheque-specific
  cheque_no: Joi.string()
    .max(50)
    .when('payment_method', {
      is: 'cheque',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    }),
  issued_date: Joi.date().iso().optional().allow(null),
  cheque_due_date: Joi.date().iso().optional().allow(null),

  redeemed_points: Joi.number().integer().min(0).optional().default(0),
  quotation_uuid: Joi.string().uuid().optional().allow(null),
  sold_at: Joi.date().iso().optional(),
  items: Joi.array().items(salesItemSchema).min(0).default([]),
  non_stock_items: Joi.array().items(nonStockSalesItemSchema).min(0).default([]),
}).custom(requireAtLeastOneLine);

// ── Save Draft ────────────────────────────────────────────────────────────────
const saveDraftSchema = Joi.object({
  sales_no: Joi.string().max(30).optional().allow(null, ''),
  customer_uuid: Joi.string().uuid().optional().allow(null, ''),
  sold_at: Joi.date().iso().optional(),
  items: Joi.array().items(salesItemSchema).min(0).default([]),
  non_stock_items: Joi.array().items(nonStockSalesItemSchema).min(0).default([]),
}).custom(requireAtLeastOneLine);

// ── Complete a Draft ──────────────────────────────────────────────────────────
const completeDraftSchema = Joi.object({
  payment_method: Joi.string().valid('cash', 'bank', 'credit', 'cheque').required(),

  bank_uuid: Joi.string()
    .uuid()
    .when('payment_method', {
      is: Joi.valid('bank', 'cheque'),
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    }),

  due_date: Joi.date()
    .iso()
    .when('payment_method', {
      is: 'credit',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null),
    }),

  cheque_no: Joi.string()
    .max(50)
    .when('payment_method', {
      is: 'cheque',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    }),
  issued_date: Joi.date().iso().optional().allow(null),
  cheque_due_date: Joi.date().iso().optional().allow(null),
  // Credit bill paid in part at the counter
  paid_now: Joi.number().min(0).precision(2).optional().allow(null),
  paid_now_method: Joi.string().valid('cash', 'bank').optional().default('cash'),
});

// ── List Sales ────────────────────────────────────────────────────────────────
const querySalesSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  customer_uuid: Joi.string().uuid().optional(),
  status: Joi.string()
    .valid('draft', 'completed', 'cancelled', 'returned', 'partially_returned')
    .optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')).optional(),
});

// ── Return Item ───────────────────────────────────────────────────────────────
const returnItemSchema = Joi.object({
  stock_uuid: Joi.string().uuid().required(),
  quantity: Joi.number().positive().min(0.001).required(),
  return_reason: Joi.string().max(255).min(3).required(),
  condition_status: Joi.string().valid('good', 'damaged', 'expired', 'defective').required(),
});

const nonStockReturnItemSchema = Joi.object({
  non_stock_sale_item_uuid: Joi.string().uuid().required(),
  quantity: Joi.number().positive().min(0.001).required(),
  return_reason: Joi.string().max(255).min(3).required(),
  condition_status: Joi.string().valid('good', 'damaged', 'expired', 'defective').required(),
});

function requireAtLeastOneReturnLine(value, helpers) {
  const items = Array.isArray(value.items) ? value.items : [];
  const nonStock = Array.isArray(value.non_stock_items) ? value.non_stock_items : [];
  if (items.length === 0 && nonStock.length === 0) {
    return helpers.error('any.custom', {
      message: 'At least one return item is required (items or non_stock_items).',
    });
  }
  return value;
}

// ── Create Return ─────────────────────────────────────────────────────────────
const createReturnSchema = Joi.object({
  refund_method: Joi.string().valid('cash', 'bank', 'credit_note').required(),

  bank_uuid: Joi.string()
    .uuid()
    .when('refund_method', {
      is: 'bank',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    }),

  notes: Joi.string().max(500).optional().allow(null, ''),
  items: Joi.array().items(returnItemSchema).min(0).default([]),
  non_stock_items: Joi.array().items(nonStockReturnItemSchema).min(0).default([]),
}).custom(requireAtLeastOneReturnLine);

module.exports = {
  createSaleSchema,
  saveDraftSchema,
  completeDraftSchema,
  querySalesSchema,
  createReturnSchema,
};
