'use strict';

/**
 * Demo and application requests of the public website
 * Base: /cs/api/v1/contact-requests
 *
 * POST   /       → Send a request    [public, limited]
 * GET    /       → List requests     [super_admin, admin]
 * PATCH  /:uuid  → Status and note   [super_admin, admin]
 */

const express = require('express');
const Joi = require('joi');
const ContactService = require('./contact.service');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');
const { requireRoleType, buildActorContext } = require('../../middlewares/rbac.middleware');
const { contactRateLimit, contactTotalLimit } = require('../../middlewares/rate-limit.middleware');

const router = express.Router();

const createSchema = Joi.object({
  request_type: Joi.string().valid('demo', 'application').required(),
  name: Joi.string().trim().min(2).max(100).required(),
  business_name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().trim().lowercase().email({ tlds: false }).max(150).required(),
  phone: Joi.string().trim().pattern(/^[+\d][\d\s()-]{6,23}$/).required(),
  business_type: Joi.string().trim().max(60).allow('', null),
  branch_count: Joi.number().integer().min(1).max(10000).allow(null),
  message: Joi.string().trim().max(1000).allow('', null),
  // Hidden in the form. People leave it empty, programs fill it in.
  website: Joi.string().max(300).allow('', null),
});
const listSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid('new', 'contacted', 'closed').allow(''),
});
const updateSchema = Joi.object({
  status: Joi.string().valid('new', 'contacted', 'closed').required(),
  note: Joi.string().trim().max(500).allow('', null),
});

function validate(schema, data) {
  const { error, value } = schema.validate(data, { stripUnknown: true });
  if (error) throw ApiError.badRequest(error.details[0].message, 'VALIDATION_ERROR');
  return value;
}

router.post('/', contactRateLimit, contactTotalLimit, async (req, res) => {
  const { website, ...data } = validate(createSchema, req.body);
  if (!website) await ContactService.create(data);
  res.status(201).json(ApiResponse.success(null, 'Thank you. We will contact you soon.'));
});

router.get('/', requireRoleType('super_admin', 'admin'), async (req, res) => {
  res.json(ApiResponse.success(await ContactService.list(validate(listSchema, req.query))));
});

router.patch('/:uuid', requireRoleType('super_admin', 'admin'), async (req, res) => {
  const { value: uuid, error } = Joi.string().uuid().validate(req.params.uuid);
  if (error) throw ApiError.notFound('Request not found');
  const { userUuid } = buildActorContext(req);
  const request = await ContactService.update(uuid, validate(updateSchema, req.body), userUuid);
  res.json(ApiResponse.success(request, 'Request updated'));
});

module.exports = router;
