const Joi = require('joi');

const createBankSchema = Joi.object({
  branch_id: Joi.string().uuid().optional().allow(null),
  account_number: Joi.string().max(50).required(),
  account_holder_name: Joi.string().max(150).required(),
  bank_name: Joi.string().max(100).required(),
  branch_name: Joi.string().max(100).optional().allow(null, ''),
  branch_code: Joi.string().max(30).optional().allow(null, ''),
  account_type: Joi.string().valid('savings', 'current', 'corporate', 'other').required(),
  opening_balance: Joi.number().min(0).precision(2).default(0),
  is_cheque_enabled: Joi.boolean().default(false),
  is_card_enabled: Joi.boolean().default(false),
});

const queryBankSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  account_type: Joi.string().valid('savings', 'current', 'corporate', 'other').optional(),
  is_active: Joi.boolean().optional(),
});

const createBankTransactionSchema = Joi.object({
  bank_uuid: Joi.string().uuid().required(),
  transaction_code: Joi.string().max(30).optional(),
  transaction_type: Joi.string().valid('credit', 'debit').required(),
  amount: Joi.number().positive().precision(2).required(),
  reference_type: Joi.string().max(30).optional().allow(null, ''),
  reference_uuid: Joi.string().uuid().optional().allow(null, ''),
  reason: Joi.string().max(255).optional().allow(null, ''),
});

const queryBankTransactionSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  bank_uuid: Joi.string().uuid().optional(),
  transaction_type: Joi.string().valid('credit', 'debit').optional(),
});

const createCashTransactionSchema = Joi.object({
  transaction_code: Joi.string().max(30).optional(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  transaction_type: Joi.string().valid('in', 'out').required(),
  amount: Joi.number().positive().precision(2).required(),
  connected_party_type: Joi.string()
    .valid('supplier', 'customer', 'employee', 'other')
    .optional()
    .allow(null, ''),
  connected_party_uuid: Joi.string().uuid().optional().allow(null, ''),
  reason: Joi.string().max(255).required(),
});

const queryCashTransactionSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  transaction_type: Joi.string().valid('in', 'out').optional(),
  connected_party_type: Joi.string().valid('supplier', 'customer', 'employee', 'other').optional(),
});

const createCreditSchema = Joi.object({
  credit_code: Joi.string().max(30).optional(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  credit_type: Joi.string().valid('payable', 'receivable').required(),
  amount: Joi.number().positive().precision(2).required(),
  connected_party_type: Joi.string().valid('supplier', 'customer', 'other').required(),
  connected_party_uuid: Joi.string().uuid().required(),
  start_date: Joi.date().iso().required(),
  due_date: Joi.date().iso().min(Joi.ref('start_date')).required(),
});

const queryCreditSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid('active', 'partially_paid', 'settled').optional(),
  credit_type: Joi.string().valid('payable', 'receivable').optional(),
  connected_party_type: Joi.string().valid('supplier', 'customer', 'other').optional(),
  connected_party_uuid: Joi.string().uuid().optional(),
  search: Joi.string().trim().max(100).optional().allow(''),
});

const creditPaymentSchema = Joi.object({
  amount: Joi.number().positive().precision(2).required(),
  payment_code: Joi.string().max(30).optional(),
  remarks: Joi.string().max(255).optional().allow(null, ''),
  ledger_type: Joi.string().valid('bank', 'cash').required(),
  bank_uuid: Joi.string().uuid().when('ledger_type', {
    is: 'bank',
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
});

const partyParamsSchema = Joi.object({
  partyType: Joi.string().valid('supplier', 'customer', 'other').required(),
  partyUuid: Joi.string().uuid().required(),
});

/** One payment from or to a party, spread over its open credits */
const partyPaymentSchema = Joi.object({
  amount: Joi.number().positive().precision(2).required(),
  credit_type: Joi.string().valid('payable', 'receivable').optional(),
  remarks: Joi.string().max(255).optional().allow(null, ''),
  ledger_type: Joi.string().valid('bank', 'cash').required(),
  bank_uuid: Joi.string().uuid().when('ledger_type', {
    is: 'bank',
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
  // empty = oldest credits first
  allocations: Joi.array()
    .items(
      Joi.object({
        credit_uuid: Joi.string().uuid().required(),
        amount: Joi.number().min(0).precision(2).required(),
      }),
    )
    .max(500)
    .optional(),
});

const createChequeSchema = Joi.object({
  cheque_no: Joi.string().max(30).required(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  bank_uuid: Joi.string().uuid().required(),
  issued_date: Joi.date().iso().required(),
  due_date: Joi.date().iso().optional().allow(null, ''),
  amount: Joi.number().positive().precision(2).required(),
  transaction_type: Joi.string().valid('in', 'out').required(),
  reason: Joi.string().max(255).optional().allow(null, ''),
});

const queryChequeSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid('issued', 'cleared', 'bounced', 'cancelled').optional(),
  bank_uuid: Joi.string().uuid().optional(),
  issued_date: Joi.date().iso().optional(),
});

const updateChequeStatusSchema = Joi.object({
  status: Joi.string().valid('cleared', 'bounced', 'cancelled').required(),
});

module.exports = {
  createBankSchema,
  queryBankSchema,
  createBankTransactionSchema,
  queryBankTransactionSchema,
  createCashTransactionSchema,
  queryCashTransactionSchema,
  createCreditSchema,
  queryCreditSchema,
  creditPaymentSchema,
  partyParamsSchema,
  partyPaymentSchema,
  createChequeSchema,
  queryChequeSchema,
  updateChequeStatusSchema,
};
