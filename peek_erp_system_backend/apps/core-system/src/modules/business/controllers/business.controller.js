'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const BusinessService = require('../services/business.service');
const BusinessValidator = require('../validators/business.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class BusinessController {
  static async create(req, res, next) {
    try {
      BusinessValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      const business = await BusinessService.create(actor, req.body);
      return res.status(201).json(ApiResponse.success(business, 'Business created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await BusinessService.list(actor, req.query);
      return res.json(ApiResponse.success(result, 'Businesses retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getOne(req, res, next) {
    try {
      BusinessValidator.validateUuid(req.params.uuid, 'business uuid');
      const business = await BusinessService.getOne(req.params.uuid, buildActorContext(req));
      return res.json(ApiResponse.success(business, 'Business retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      BusinessValidator.validateUuid(req.params.uuid, 'business uuid');
      BusinessValidator.validateUpdate(req.body);
      const actor = buildActorContext(req);
      const business = await BusinessService.update(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(business, 'Business updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      BusinessValidator.validateUuid(req.params.uuid, 'business uuid');
      const actor = buildActorContext(req);
      const result = await BusinessService.remove(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Business deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = BusinessController;
