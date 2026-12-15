const Joi = require('joi');

const createSupplierSchema = Joi.object({
  supplier_code: Joi.string().max(50).optional(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  name: Joi.string().max(150).required(),
  phone: Joi.string().max(20).optional().allow(null, ''),
  email: Joi.string().email().max(100).optional().allow(null, ''),
});

const updateSupplierSchema = Joi.object({
  name: Joi.string().max(150),
  phone: Joi.string().max(20).allow(null, ''),
  email: Joi.string().email().max(100).allow(null, ''),
}).min(1);

const querySupplierSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().max(50).optional().allow(''),
  status: Joi.string().valid('active', 'inactive').optional(),
});

const setStatusSchema = Joi.object({
  status: Joi.string().valid('active', 'inactive').required(),
});

const createContactSchema = Joi.object({
  contact_code: Joi.string().max(20).required(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  name: Joi.string().max(100).required(),
  phone: Joi.string().max(20).optional().allow(null, ''),
  email: Joi.string().email().max(100).optional().allow(null, ''),
  designation: Joi.string().max(50).optional().allow(null, ''),
});

const updateContactSchema = Joi.object({
  name: Joi.string().max(100),
  phone: Joi.string().max(20).allow(null, ''),
  email: Joi.string().email().max(100).allow(null, ''),
  designation: Joi.string().max(50).allow(null, ''),
}).min(1);

// Standardized Contract Payloads mappings
const contractPayloadSchema = Joi.object({
  contract_code: Joi.string().max(30).optional(),
  branch_id: Joi.string().uuid().optional().allow(null, ''),
  contact_person_uuid: Joi.string().uuid().optional().allow(null, ''),
  start_date: Joi.date().iso().required(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')).required(),
});

const cancelContractSchema = Joi.object({
  cancel_reason: Joi.string().max(255).min(3).required(),
});

const queryContractSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  supplier_uuid: Joi.string().uuid().optional(),
  status: Joi.string().valid('active', 'expired', 'cancelled').optional(),
  search_date: Joi.date().iso().optional(),
});

module.exports = {
  createSupplierSchema,
  updateSupplierSchema,
  querySupplierSchema,
  setStatusSchema,
  createContactSchema,
  updateContactSchema,
  contractPayloadSchema,
  cancelContractSchema,
  queryContractSchema,
};
