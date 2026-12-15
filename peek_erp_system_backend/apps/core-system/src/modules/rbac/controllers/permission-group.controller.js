const ApiResponse = require('../../../utils/ApiResponse');
const PermissionGroupService = require('../services/permission-group.service');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class PermissionGroupController {
  static async create(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const group = await PermissionGroupService.createGroup(actor, req.body);
      return res
        .status(201)
        .json(ApiResponse.success(group, 'Permission group created successfully'));
    } catch (error) {
      return next(error);
    }
  }

  static async list(req, res, next) {
    try {
      const groups = await PermissionGroupService.listGroups(req.query);
      return res.json(ApiResponse.success(groups, 'Permission groups retrieved'));
    } catch (error) {
      return next(error);
    }
  }

  static async getOne(req, res, next) {
    try {
      const group = await PermissionGroupService.getGroupWithPermissions(req.params.uuid);
      return res.json(ApiResponse.success(group, 'Permission group retrieved'));
    } catch (error) {
      return next(error);
    }
  }

  static async update(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const group = await PermissionGroupService.updateGroup(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(group, 'Permission group updated'));
    } catch (error) {
      return next(error);
    }
  }

  static async remove(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionGroupService.deleteGroup(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Permission group deleted'));
    } catch (error) {
      return next(error);
    }
  }

  static async addPermission(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionGroupService.addPermissionToGroup(
        actor,
        req.params.uuid,
        req.body.permission_uuid,
      );
      return res.status(201).json(ApiResponse.success(result, 'Permission added to group'));
    } catch (error) {
      return next(error);
    }
  }

  static async removePermission(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionGroupService.removePermissionFromGroup(
        actor,
        req.params.uuid,
        req.params.permissionUuid,
      );
      return res.json(ApiResponse.success(result, 'Permission removed from group'));
    } catch (error) {
      return next(error);
    }
  }

  static async assignToRole(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionGroupService.assignGroupToRole(
        actor,
        req.params.roleUuid,
        req.body.group_uuid,
      );
      return res.status(201).json(ApiResponse.success(result, 'Group assigned to role'));
    } catch (error) {
      return next(error);
    }
  }

  static async removeFromRole(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const result = await PermissionGroupService.removeGroupFromRole(
        actor,
        req.params.roleUuid,
        req.params.groupUuid,
      );
      return res.json(ApiResponse.success(result, 'Group removed from role'));
    } catch (error) {
      return next(error);
    }
  }

  static async getRoleGroups(req, res, next) {
    try {
      const result = await PermissionGroupService.getRoleGroups(req.params.roleUuid);
      return res.json(ApiResponse.success(result, 'Role groups retrieved'));
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = PermissionGroupController;
