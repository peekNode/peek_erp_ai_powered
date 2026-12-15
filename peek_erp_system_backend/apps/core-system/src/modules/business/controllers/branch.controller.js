'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const BranchService = require('../services/branch.service');
const BranchValidator = require('../validators/branch.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class BranchController {
  static async create(req, res, next) {
    try {
      BranchValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      const branch = await BranchService.create(actor, req.body);
      return res.status(201).json(ApiResponse.success(branch, 'Branch created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const result = await BranchService.list(req.query, buildActorContext(req));
      return res.json(ApiResponse.success(result, 'Branches retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getOne(req, res, next) {
    try {
      BranchValidator.validateUuid(req.params.uuid, 'branch uuid');
      const branch = await BranchService.getOne(req.params.uuid, buildActorContext(req));
      return res.json(ApiResponse.success(branch, 'Branch retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      BranchValidator.validateUuid(req.params.uuid, 'branch uuid');
      BranchValidator.validateUpdate(req.body);
      const actor = buildActorContext(req);
      const branch = await BranchService.update(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(branch, 'Branch updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      BranchValidator.validateUuid(req.params.uuid, 'branch uuid');
      const actor = buildActorContext(req);
      const result = await BranchService.remove(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Branch deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = BranchController;
