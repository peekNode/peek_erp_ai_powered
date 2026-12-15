const DefinitionService = require('../services/definition.service');
const AuditService = require('../services/audit.service');
const ApiResponse = require('../../../utils/ApiResponse');

class DefinitionController {
  static async create(req, res, next) {
    try {
      const definition = await DefinitionService.createDefinition(req.body, req.context.userUuid);
      return res
        .status(201)
        .json(ApiResponse.success(definition, 'Setting definition created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const definitions = await DefinitionService.listDefinitions(req.query);
      return res.json(ApiResponse.success(definitions, 'Definitions retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getOne(req, res, next) {
    try {
      const definition = await DefinitionService.getDefinition(req.params.uuid);
      return res.json(ApiResponse.success(definition, 'Definition retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async auditLogs(req, res, next) {
    try {
      const rows = await AuditService.getLogsForSetting(req.params.uuid);
      const data = rows.map((row) => (typeof row.toJSON === 'function' ? row.toJSON() : row));
      return res.json(ApiResponse.success(data, 'Audit logs retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const definition = await DefinitionService.updateDefinition(
        req.params.uuid,
        req.body,
        req.context.userUuid,
      );
      return res.json(ApiResponse.success(definition, 'Setting definition updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async delete(req, res, next) {
    try {
      await DefinitionService.deleteDefinition(req.params.uuid, req.context.userUuid);
      return res.json(ApiResponse.success(null, 'Setting definition deleted successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = DefinitionController;
