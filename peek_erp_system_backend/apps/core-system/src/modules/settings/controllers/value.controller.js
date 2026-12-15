const ValueService = require('../services/value.service');
const ApiResponse = require('../../../utils/ApiResponse');

class ValueController {
  static async getEffective(req, res, next) {
    try {
      const { category_uuid, key } = req.query;
      const context = {
        user_uuid: req.context.userUuid,
        branch_uuid: req.context.branchUuid,
        business_uuid: req.context.businessUuid,
      };

      const result = await ValueService.getEffectiveValue(category_uuid, key, context);
      return res.json(ApiResponse.success(result, 'Effective value retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getAll(req, res, next) {
    try {
      const { category_uuid } = req.query;
      const context = {
        category_uuid,
        user_uuid: req.context.userUuid,
        branch_uuid: req.context.branchUuid,
        business_uuid: req.context.businessUuid,
      };

      const results = await ValueService.getAllEffectiveSettings(context);
      return res.json(ApiResponse.success(results, 'Effective settings retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async updateBusiness(req, res, next) {
    try {
      const actorContext = {
        userUuid: req.context.userUuid,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      };

      const dto = {
        ...req.body,
        target_uuid: req.context.businessUuid,
      };

      const result = await ValueService.updateValue('business', dto, actorContext);
      return res.json(ApiResponse.success(result, 'Business setting updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async updateBranch(req, res, next) {
    try {
      const actorContext = {
        userUuid: req.context.userUuid,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      };

      const dto = {
        ...req.body,
        target_uuid: req.context.branchUuid,
        business_uuid: req.context.businessUuid,
      };

      const result = await ValueService.updateValue('branch', dto, actorContext);
      return res.json(ApiResponse.success(result, 'Branch setting updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async updateUser(req, res, next) {
    try {
      const actorContext = {
        userUuid: req.context.userUuid,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      };

      const dto = {
        ...req.body,
        target_uuid: req.context.userUuid,
        business_uuid: req.context.businessUuid,
        branch_uuid: req.context.branchUuid,
      };

      const result = await ValueService.updateValue('user', dto, actorContext);
      return res.json(ApiResponse.success(result, 'User setting updated successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = ValueController;
