const ApiResponse = require('../../../utils/ApiResponse');
const RoleService = require('../services/role.service');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class RoleController {
  static async create(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const role = await RoleService.createRole(actor, req.body);
      return res.status(201).json(ApiResponse.success(role, 'Role created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const roles = await RoleService.listRoles(actor, req.query);
      return res.json(ApiResponse.success(roles, 'Roles retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async getOne(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const role = await RoleService.getRole(actor, req.params.uuid);
      return res.json(ApiResponse.success(role, 'Role retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const role = await RoleService.updateRole(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(role, 'Role updated'));
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await RoleService.deleteRole(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Role deleted successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async reactivate(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const role = await RoleService.reactivateRole(actor, req.params.uuid);
      return res.json(ApiResponse.success(role, 'Role reactivated successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = RoleController;
