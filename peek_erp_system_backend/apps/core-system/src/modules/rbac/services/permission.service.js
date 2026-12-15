const { Permission, Role, RolePermission } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const HierarchyService = require('./hierarchy.service');
const ScopeService = require('./scope.service');
const RbacResolverService = require('./rbac-resolver.service');

class PermissionService {
  static buildPermissionCode(layer, moduleName, resource, action) {
    return `${layer.toUpperCase()}:${moduleName.toUpperCase()}:${resource.toUpperCase()}:${action.toUpperCase()}`;
  }

  /**
   * Create a new permission. Only super_admin+ can create permissions.
   * @param {object} actorContext - { userUuid, highestRoleType }
   * @param {object} dto - { module, resource, action, description }
   */
  static async createPermission(actorContext, dto) {
    const { userUuid } = actorContext;

    // Only super_admin+ (priority <= 1) can create permissions
    const allowed = await HierarchyService.hasMinimumRoleType(
      actorContext.roleUuids,
      'super_admin',
    );
    if (!allowed) {
      throw ApiError.forbidden(
        'Only super_admin or higher can create permissions',
        'RBAC_INSUFFICIENT_ROLE',
      );
    }

    const {
      layer = 'BACKEND',
      module: mod,
      resource,
      action,
      description,
      permission_code: directCode,
    } = dto;
    const permission_code =
      directCode || PermissionService.buildPermissionCode(layer, mod, resource, action);

    const existing = await Permission.findOne({ where: { permission_code } });
    if (existing) {
      if (existing.is_deleted) {
        throw ApiError.conflict(
          `Permission ${permission_code} already exists but is inactive`,
          'PERMISSION_DELETED_EXISTS',
          { uuid: existing.uuid },
        );
      }
      throw ApiError.conflict(
        `Permission ${permission_code} already exists`,
        'PERMISSION_DUPLICATE',
      );
    }

    return Permission.create(
      {
        layer: layer.toUpperCase(),
        module: mod.toLowerCase(),
        resource: resource.toLowerCase(),
        action: action.toLowerCase(),
        permission_code,
        description,
        created_by: userUuid,
      },
      { userId: userUuid },
    );
  }

  /**
   * List all active permissions.
   * @param {object} filters - { layer, module, resource, action, search }
   */
  static async listPermissions(filters = {}) {
    const where = { is_active: true, is_deleted: false };
    if (filters.layer) where.layer = String(filters.layer).toUpperCase();
    if (filters.module) where.module = filters.module;
    if (filters.resource) where.resource = filters.resource;
    if (filters.action) where.action = filters.action;
    if (filters.search) {
      where[Op.or] = [
        { permission_code: { [Op.iLike]: `%${filters.search}%` } },
        { description: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }
    return Permission.findAll({
      where,
      order: [
        ['module', 'ASC'],
        ['resource', 'ASC'],
        ['action', 'ASC'],
      ],
    });
  }

  static async updatePermission(actorContext, permissionUuid, dto) {
    const allowed = await HierarchyService.hasMinimumRoleType(
      actorContext.roleUuids,
      'super_admin',
    );
    if (!allowed) {
      throw ApiError.forbidden(
        'Only super_admin or higher can update permissions',
        'RBAC_INSUFFICIENT_ROLE',
      );
    }

    const permission = await Permission.findOne({
      where: { uuid: permissionUuid, is_deleted: false },
    });
    if (!permission) throw ApiError.notFound('Permission not found', 'PERMISSION_NOT_FOUND');

    const nextLayer = dto.layer ? dto.layer.toUpperCase() : permission.layer;
    const nextModule = dto.module ? dto.module.toLowerCase() : permission.module;
    const nextResource = dto.resource ? dto.resource.toLowerCase() : permission.resource;
    const nextAction = dto.action ? dto.action.toLowerCase() : permission.action;
    const nextCode = PermissionService.buildPermissionCode(
      nextLayer,
      nextModule,
      nextResource,
      nextAction,
    );

    const duplicate = await Permission.findOne({
      where: {
        permission_code: nextCode,
        uuid: { [Op.ne]: permission.uuid },
      },
    });
    if (duplicate) {
      throw ApiError.conflict(`Permission ${nextCode} already exists`, 'PERMISSION_DUPLICATE');
    }

    await permission.update(
      {
        layer: nextLayer,
        module: nextModule,
        resource: nextResource,
        action: nextAction,
        permission_code: nextCode,
        description: dto.description !== undefined ? dto.description : permission.description,
        is_active: dto.is_active !== undefined ? dto.is_active : permission.is_active,
        updated_by: actorContext.userUuid,
        updated_at: new Date(),
      },
      { userId: actorContext.userUuid },
    );

    return permission;
  }

  static async deletePermission(actorContext, permissionUuid) {
    const allowed = await HierarchyService.hasMinimumRoleType(
      actorContext.roleUuids,
      'super_admin',
    );
    if (!allowed) {
      throw ApiError.forbidden(
        'Only super_admin or higher can delete permissions',
        'RBAC_INSUFFICIENT_ROLE',
      );
    }

    const permission = await Permission.findOne({
      where: { uuid: permissionUuid, is_deleted: false },
    });
    if (!permission) throw ApiError.notFound('Permission not found', 'PERMISSION_NOT_FOUND');

    const inUse = await RolePermission.count({
      where: { permission_uuid: permissionUuid, deleted_at: null },
    });
    if (inUse > 0) {
      throw ApiError.conflict(
        `Cannot delete permission; it is assigned to ${inUse} role mapping(s)`,
        'PERMISSION_IN_USE',
      );
    }

    await permission.update(
      {
        is_deleted: true,
        is_active: false,
        deleted_at: new Date(),
        deleted_by: actorContext.userUuid,
      },
      { userId: actorContext.userUuid },
    );

    return { message: 'Permission deleted successfully', uuid: permissionUuid };
  }

  /**
   * Assign permissions to a role.
   * Actor must be above the target role to assign permissions.
   * @param {object} actorContext
   * @param {string} roleUuid
   * @param {string[]} permissionUuids
   */
  static async assignPermissionsToRole(actorContext, roleUuid, permissionUuids) {
    const { userUuid, roleUuids } = actorContext;

    const role = await Role.findByPk(roleUuid);
    if (!role || role.deleted_at) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    // Cannot assign permissions to system role directly
    if (role.role_type === 'system') {
      throw ApiError.forbidden(
        'Cannot manually assign permissions to the system role',
        'PROTECTED_ROLE',
      );
    }

    // super_admin (and system) can manage permissions on any non-system role.
    // For lower actors, they must be a proper ancestor in the hierarchy.
    const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
      roleUuids,
      'super_admin',
    );

    const canManage =
      actorIsSuperAdminOrHigher || (await HierarchyService.canManageRole(roleUuids, roleUuid));

    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot assign permissions to a role at or above your level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }
    ScopeService.assertRoleEditable(actorContext, role);

    const permissions = await Permission.findAll({
      where: { uuid: { [Op.in]: permissionUuids }, is_active: true, is_deleted: false },
    });

    if (permissions.length === 0)
      throw ApiError.notFound('Permissions not found', 'PERMISSION_NOT_FOUND');

    // Only grant what you hold; platform-only codes never go to business roles
    ScopeService.assertCanGrant(
      actorContext,
      role,
      permissions.map((p) => p.permission_code),
    );

    const validPermissionUuids = permissions.map((p) => p.uuid);

    // Include soft-deleted rows so we can restore them instead of inserting duplicates
    // (unique constraint on role_uuid + permission_uuid would otherwise fail).
    const allExisting = await RolePermission.findAll({
      where: { role_uuid: roleUuid, permission_uuid: { [Op.in]: validPermissionUuids } },
      paranoid: false,
    });

    const activePermUuids = new Set(
      allExisting.filter((m) => !m.deleted_at).map((m) => m.permission_uuid),
    );
    const softDeleted = allExisting.filter((m) => m.deleted_at !== null);
    const allExistingPermUuids = new Set(allExisting.map((m) => m.permission_uuid));

    // Restore previously revoked mappings
    if (softDeleted.length > 0) {
      await Promise.all(softDeleted.map((m) => m.restore()));
    }

    // Only create rows that have never existed
    const newUuids = validPermissionUuids.filter((uuid) => !allExistingPermUuids.has(uuid));
    if (newUuids.length > 0) {
      const mappingsToCreate = newUuids.map((uuid) => ({
        role_uuid: roleUuid,
        permission_uuid: uuid,
        created_by: userUuid,
      }));
      await RolePermission.bulkCreate(mappingsToCreate);
    }

    void activePermUuids; // already active — nothing to do

    RbacResolverService.invalidateAll(); // holders of this role get the change immediately
    return { message: 'Permissions assigned successfully' };
  }

  /**
   * Revoke permissions from a role.
   * @param {object} actorContext
   * @param {string} roleUuid
   * @param {string[]} permissionUuids
   */
  static async revokePermissionsFromRole(actorContext, roleUuid, permissionUuids) {
    const { userUuid, roleUuids } = actorContext;

    const role = await Role.findByPk(roleUuid);
    if (!role || role.deleted_at) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    if (role.role_type === 'system') {
      throw ApiError.forbidden('Cannot modify system role permissions', 'PROTECTED_ROLE');
    }

    const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
      roleUuids,
      'super_admin',
    );

    const canManage =
      actorIsSuperAdminOrHigher || (await HierarchyService.canManageRole(roleUuids, roleUuid));

    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot revoke permissions from a role at or above your level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }
    ScopeService.assertRoleEditable(actorContext, role);

    await RolePermission.destroy({
      where: { role_uuid: roleUuid, permission_uuid: { [Op.in]: permissionUuids } },
    });
    RbacResolverService.invalidateAll();
    return { message: 'Permissions revoked successfully' };
  }

  /**
   * Get all permissions for a role.
   */
  static async getRolePermissions(roleUuid) {
    const role = await Role.findOne({
      where: { uuid: roleUuid },
      include: [
        {
          association: 'permissions',
          where: { is_active: true, is_deleted: false },
          required: false,
          through: { attributes: [] },
        },
        {
          association: 'permissionGroups',
          required: false,
          through: { attributes: [] },
          include: [
            {
              association: 'permissions',
              required: false,
              where: { is_active: true, is_deleted: false },
              through: { attributes: [] },
            },
          ],
        },
      ],
    });
    if (!role) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');
    return {
      role: {
        uuid: role.uuid,
        name: role.name,
        role_code: role.role_code,
        role_type: role.role_type,
        is_active: role.is_active,
      },
      permissions: role.permissions || [],
      permission_groups: role.permissionGroups || [],
    };
  }

  /**
   * Reactivate a soft-deleted permission.
   * @param {object} actorContext
   * @param {string} permissionUuid
   */
  static async reactivatePermission(actorContext, permissionUuid) {
    const allowed = await HierarchyService.hasMinimumRoleType(
      actorContext.roleUuids,
      'super_admin',
    );
    if (!allowed) {
      throw ApiError.forbidden(
        'Only super_admin or higher can restore permissions',
        'RBAC_INSUFFICIENT_ROLE',
      );
    }

    const permission = await Permission.findOne({
      where: { uuid: permissionUuid },
    });
    if (!permission) throw ApiError.notFound('Permission not found', 'PERMISSION_NOT_FOUND');
    if (!permission.is_deleted)
      throw ApiError.badRequest('Permission is already active', 'PERMISSION_ACTIVE');

    await permission.update(
      {
        is_deleted: false,
        is_active: true,
        deleted_at: null,
        deleted_by: null,
        updated_by: actorContext.userUuid,
        updated_at: new Date(),
      },
      { userId: actorContext.userUuid },
    );

    return permission;
  }
}

module.exports = PermissionService;
