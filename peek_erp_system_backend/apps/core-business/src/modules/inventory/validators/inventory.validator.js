const Joi = require('joi');

const createStockMovementSchema = Joi.object({
  movement_code: Joi.string().max(30).required(),
  branch_id: Joi.string().uuid().required(),
  product_uuid: Joi.string().uuid().required(),
  movement_type: Joi.string().valid('sale', 'purchase', 'adjustment', 'transfer').required(),
  movement_direction: Joi.string().valid('in', 'out').when('movement_type', {
    is: 'adjustment',
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
  quantity: Joi.number().positive().precision(3).required(),
  purchase_price: Joi.number().min(0).precision(2).default(0.0),
  selling_price: Joi.number().min(0).precision(2).default(0.0),
  expiry_date: Joi.date().iso().allow(null).optional(),

  destination_branch_id: Joi.string().uuid().when('movement_type', {
    is: 'transfer',
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),

  reference_type: Joi.string().max(30).allow(null, '').optional(),
  reference_uuid: Joi.string().uuid().allow(null, '').optional(),
  remarks: Joi.string().max(255).allow(null, '').optional(),
});

const queryStockMovementSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  product_uuid: Joi.string().uuid().optional(),
  branch_id: Joi.string().uuid().optional(),
});

const queryCurrentStockSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  product_uuid: Joi.string().uuid().optional(),
  branch_id: Joi.string().uuid().optional(),
  low_stock: Joi.boolean().optional().default(false),
  search: Joi.string().max(100).optional().allow(''),
});

const stockAdjustmentItemSchema = Joi.object({
  product_uuid: Joi.string().uuid().required(),
  stock_uuid: Joi.string().uuid().optional().allow(null),
  quantity: Joi.number().positive().precision(3).required(),
  adjustment_type: Joi.string().valid('increase', 'decrease').required(),
  purchase_price: Joi.number().min(0).precision(2).optional().allow(null),
});

const ADJUSTMENT_TYPES = [
  'expired_disposal',
  'branch_transfer',
  'supplier_return',
  'damage_write_off',
  'audit_correction',
  'stock_addition',
];

const createStockAdjustmentSchema = Joi.object({
  branch_id: Joi.string().uuid().required(),
  adjustment_type: Joi.string()
    .valid(...ADJUSTMENT_TYPES)
    .required(),
  reason: Joi.string().max(255).required(),
  destination_branch_id: Joi.string()
    .uuid()
    .when('adjustment_type', {
      is: 'branch_transfer',
      then: Joi.required(),
      otherwise: Joi.optional().allow(null, ''),
    }),
  connected_party_type: Joi.string().valid('supplier', 'customer').optional().allow(null, ''),
  connected_party_uuid: Joi.string().uuid().optional().allow(null, ''),
  items: Joi.array().items(stockAdjustmentItemSchema).min(1).required(),
});

const queryStockAdjustmentSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid('pending', 'approved', 'rejected').optional(),
  branch_id: Joi.string().uuid().optional(),
});

// ── Expiry ──────────────────────────────────────────────────────────────────
const queryExpirySchema = Joi.object({
  status: Joi.string().valid('open', 'expired', 'soon', 'handled').default('open'),
  branch_id: Joi.string().uuid().optional(),
  search: Joi.string().max(100).optional().allow(''),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(200).default(50),
});

const expiryActionSchema = Joi.object({
  action: Joi.string().valid('dispose', 'return', 'replace', 'handled', 'fix_date').required(),
  stock_uuids: Joi.array().items(Joi.string().uuid()).min(1).max(500).unique().required(),
  // 'handled' keeps the stock, so say what was done (e.g. "sold at 20% off")
  note: Joi.when('action', {
    is: 'handled',
    then: Joi.string().trim().min(2).max(200).required(),
    otherwise: Joi.string().trim().max(200).allow('', null),
  }),
  supplier_uuid: Joi.string().uuid().when('action', { is: Joi.valid('return', 'replace'), then: Joi.required(), otherwise: Joi.forbidden() }),
  // a return: the supplier owes the cost (credit) or pays it now (cash)
  settlement: Joi.string().valid('credit', 'cash').when('action', { is: 'return', then: Joi.required(), otherwise: Joi.forbidden() }),
  due_date: Joi.date().iso().when('settlement', { is: 'credit', then: Joi.optional(), otherwise: Joi.forbidden() }),
  // the date of the replacement goods, or the corrected date
  new_expiry_date: Joi.date().iso().when('action', { is: Joi.valid('replace', 'fix_date'), then: Joi.required(), otherwise: Joi.forbidden() }),
});

module.exports = {
  queryExpirySchema,
  expiryActionSchema,
  createStockMovementSchema,
  queryStockMovementSchema,
  queryCurrentStockSchema,
  createStockAdjustmentSchema,
  queryStockAdjustmentSchema,
};
