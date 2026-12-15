const ApiResponse = require('../../../utils/ApiResponse');
const PermissionService = require('../services/permission.service');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class PermissionController {
  static async create(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const perm = await PermissionService.createPermission(actor, req.body);
      return res.status(201).json(ApiResponse.success(perm, 'Permission created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const perms = await PermissionService.listPermissions(req.query);
      return res.json(ApiResponse.success(perms, 'Permissions retrieved'));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionService.updatePermission(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(result, 'Permission updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionService.deletePermission(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Permission deleted successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async reactivate(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionService.reactivatePermission(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Permission reactivated successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async assignToRole(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const { uuid: roleUuid } = req.params;
      const { permission_ids } = req.body;
      const result = await PermissionService.assignPermissionsToRole(
        actor,
        roleUuid,
        permission_ids,
      );
      return res.status(201).json(ApiResponse.success(result, 'Permissions assigned to role'));
    } catch (err) {
      next(err);
    }
  }

  static async revokeFromRole(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const { uuid: roleUuid } = req.params;
      const { permission_ids } = req.body;
      const result = await PermissionService.revokePermissionsFromRole(
        actor,
        roleUuid,
        permission_ids,
      );
      return res.json(ApiResponse.success(result, 'Permissions revoked from role'));
    } catch (err) {
      next(err);
    }
  }

  static async getRolePermissions(req, res, next) {
    try {
      const perms = await PermissionService.getRolePermissions(req.params.uuid);
      return res.json(ApiResponse.success(perms, 'Role permissions retrieved'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = PermissionController;
