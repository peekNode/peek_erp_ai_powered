const ApiResponse = require('../../../utils/ApiResponse');
const UserRoleService = require('../services/user-role.service');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class UserRoleController {
  static async assign(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await UserRoleService.assignRole(actor, req.body);
      return res.status(201).json(ApiResponse.success(result, 'Role assigned to user'));
    } catch (err) {
      next(err);
    }
  }

  static async revoke(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await UserRoleService.revokeRole(actor, req.body);
      return res.json(ApiResponse.success(result, 'Role revoked from user'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const assignments = await UserRoleService.listAssignments(actor, req.filters || {});
      return res.json(ApiResponse.success(assignments, 'Role assignments retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async revokeById(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await UserRoleService.revokeAssignment(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Role revoked from user'));
    } catch (err) {
      next(err);
    }
  }

  static async getUserRoles(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const { userUuid } = req.params;
      const assignments = await UserRoleService.getUserRoles(actor, userUuid);
      return res.json(ApiResponse.success(assignments, 'User roles retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async getMyRoles(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const assignments = await UserRoleService.getUserRoles(actor, actor.userUuid);
      const permissions = await UserRoleService.getEffectivePermissions(actor.userUuid);
      return res.json(
        ApiResponse.success(
          { roles: assignments, permissions: [...permissions] },
          'Your roles and permissions retrieved',
        ),
      );
    } catch (err) {
      next(err);
    }
  }
}

module.exports = UserRoleController;
