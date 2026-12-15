const {
  Permission,
  Role,
  PermissionGroup,
  GroupPermission,
  RoleGroup,
} = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const HierarchyService = require('./hierarchy.service');
const ScopeService = require('./scope.service');
const RbacResolverService = require('./rbac-resolver.service');

class PermissionGroupService {
  static async assertGroupAdminAccess(actorContext) {
    const allowed = await HierarchyService.hasMinimumRoleType(
      actorContext.roleUuids || [],
      'super_admin',
    );
    if (!allowed) {
      throw ApiError.forbidden(
        'Only super_admin or higher can manage permission groups',
        'RBAC_INSUFFICIENT_ROLE',
      );
    }
  }

  static async createGroup(actorContext, dto) {
    await PermissionGroupService.assertGroupAdminAccess(actorContext);

    const existing = await PermissionGroup.findOne({
      where: { name: dto.name.trim() },
      paranoid: false,
    });
    if (existing) {
      if (existing.deleted_at) {
        throw ApiError.conflict(
          'Permission group already exists but is inactive',
          'GROUP_DELETED_EXISTS',
          { uuid: existing.uuid },
        );
      }
      throw ApiError.conflict('Permission group already exists', 'GROUP_DUPLICATE');
    }

    return PermissionGroup.create({
      name: dto.name.trim(),
      description: dto.description || null,
    });
  }

  static async updateGroup(actorContext, groupUuid, dto) {
    await PermissionGroupService.assertGroupAdminAccess(actorContext);

    const group = await PermissionGroup.findByPk(groupUuid);
    if (!group) throw ApiError.notFound('Permission group not found', 'GROUP_NOT_FOUND');

    if (dto.name && dto.name.trim() !== group.name) {
      const duplicate = await PermissionGroup.findOne({
        where: {
          name: dto.name.trim(),
          uuid: { [Op.ne]: groupUuid },
        },
      });
      if (duplicate) throw ApiError.conflict('Permission group already exists', 'GROUP_DUPLICATE');
    }

    await group.update({
      name: dto.name !== undefined ? dto.name.trim() : group.name,
      description: dto.description !== undefined ? dto.description : group.description,
    });

    return group;
  }

  static async deleteGroup(actorContext, groupUuid) {
    await PermissionGroupService.assertGroupAdminAccess(actorContext);

    const group = await PermissionGroup.findByPk(groupUuid);
    if (!group) throw ApiError.notFound('Permission group not found', 'GROUP_NOT_FOUND');

    await group.destroy();
    return { message: 'Permission group deleted successfully', uuid: groupUuid };
  }

  static async listGroups(filters = {}) {
    const where = {};
    if (filters.search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${filters.search}%` } },
        { description: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }

    return PermissionGroup.findAll({
      where,
      include: [
        {
          association: 'permissions',
          required: false,
          where: { is_active: true, is_deleted: false },
          through: { attributes: [] },
          attributes: ['uuid', 'permission_code', 'module', 'resource', 'action', 'description'],
        },
        {
          association: 'roles',
          required: false,
          where: { deleted_at: null },
          through: { attributes: [] },
          attributes: ['uuid', 'name', 'role_code', 'role_type'],
        },
      ],
      order: [['name', 'ASC']],
    });
  }

  static async getGroupWithPermissions(groupUuid) {
    const group = await PermissionGroup.findByPk(groupUuid, {
      include: [
        {
          association: 'permissions',
          required: false,
          where: { is_active: true, is_deleted: false },
          through: { attributes: [] },
          attributes: ['uuid', 'permission_code', 'module', 'resource', 'action', 'description'],
        },
        {
          association: 'roles',
          required: false,
          where: { deleted_at: null },
          through: { attributes: [] },
          attributes: ['uuid', 'name', 'role_code', 'role_type'],
        },
      ],
    });

    if (!group) throw ApiError.notFound('Permission group not found', 'GROUP_NOT_FOUND');
    return group;
  }

  static async addPermissionToGroup(actorContext, groupUuid, permissionUuid) {
    await PermissionGroupService.assertGroupAdminAccess(actorContext);

    const group = await PermissionGroup.findByPk(groupUuid);
    if (!group) throw ApiError.notFound('Permission group not found', 'GROUP_NOT_FOUND');

    const permission = await Permission.findOne({
      where: { uuid: permissionUuid, is_active: true, is_deleted: false },
    });
    if (!permission) throw ApiError.notFound('Permission not found', 'PERMISSION_NOT_FOUND');

    const existing = await GroupPermission.findOne({
      where: { group_uuid: groupUuid, permission_uuid: permissionUuid, deleted_at: null },
    });
    if (existing) {
      throw ApiError.conflict(
        'Permission already assigned to this group',
        'GROUP_PERMISSION_EXISTS',
      );
    }

    return GroupPermission.create({ group_uuid: groupUuid, permission_uuid: permissionUuid });
  }

  static async removePermissionFromGroup(actorContext, groupUuid, permissionUuid) {
    await PermissionGroupService.assertGroupAdminAccess(actorContext);

    const assignment = await GroupPermission.findOne({
      where: { group_uuid: groupUuid, permission_uuid: permissionUuid, deleted_at: null },
    });

    if (!assignment) {
      throw ApiError.notFound(
        'Permission is not assigned to this group',
        'GROUP_PERMISSION_NOT_FOUND',
      );
    }

    await assignment.destroy();
    return { message: 'Permission removed from group successfully' };
  }

  static async assignGroupToRole(actorContext, roleUuid, groupUuid) {
    const { roleUuids } = actorContext;

    const role = await Role.findByPk(roleUuid);
    if (!role || role.deleted_at) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    if (role.role_type === 'system') {
      throw ApiError.forbidden('Cannot modify system role groups', 'PROTECTED_ROLE');
    }

    const group = await PermissionGroup.findByPk(groupUuid);
    if (!group) throw ApiError.notFound('Permission group not found', 'GROUP_NOT_FOUND');

    const isTargetSuperAdmin = role.role_type === 'super_admin';
    const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
      roleUuids,
      'super_admin',
    );

    const canManage =
      (await HierarchyService.canManageRole(roleUuids, roleUuid)) ||
      (isTargetSuperAdmin && actorIsSuperAdminOrHigher);

    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot assign groups to a role at or above your level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }
    ScopeService.assertRoleEditable(actorContext, role);

    // Assigning a group grants every permission in it — same grant rules apply
    const groupPerms = await group.getPermissions({
      where: { is_active: true, is_deleted: false },
      attributes: ['permission_code'],
    });
    ScopeService.assertCanGrant(
      actorContext,
      role,
      groupPerms.map((p) => p.permission_code),
    );

    const existing = await RoleGroup.findOne({
      where: { role_uuid: roleUuid, group_uuid: groupUuid, deleted_at: null },
    });
    if (existing) {
      throw ApiError.conflict('Group already assigned to this role', 'ROLE_GROUP_EXISTS');
    }

    const created = await RoleGroup.create({ role_uuid: roleUuid, group_uuid: groupUuid });
    RbacResolverService.invalidateAll();
    return created;
  }

  static async removeGroupFromRole(actorContext, roleUuid, groupUuid) {
    const { roleUuids } = actorContext;

    const role = await Role.findByPk(roleUuid);
    if (!role || role.deleted_at) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    const isTargetSuperAdmin = role.role_type === 'super_admin';
    const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
      roleUuids,
      'super_admin',
    );

    const canManage =
      (await HierarchyService.canManageRole(roleUuids, roleUuid)) ||
      (isTargetSuperAdmin && actorIsSuperAdminOrHigher);

    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot remove groups from a role at or above your level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }
    ScopeService.assertRoleEditable(actorContext, role);

    const assignment = await RoleGroup.findOne({
      where: { role_uuid: roleUuid, group_uuid: groupUuid, deleted_at: null },
    });
    if (!assignment)
      throw ApiError.notFound('Role group assignment not found', 'ROLE_GROUP_NOT_FOUND');

    await assignment.destroy();
    RbacResolverService.invalidateAll();
    return { message: 'Group removed from role successfully' };
  }

  static async getRoleGroups(roleUuid) {
    const role = await Role.findByPk(roleUuid, {
      include: [
        {
          association: 'permissionGroups',
          through: { attributes: [] },
          include: [
            {
              association: 'permissions',
              required: false,
              where: { is_active: true, is_deleted: false },
              through: { attributes: [] },
              attributes: ['uuid', 'permission_code', 'module', 'resource', 'action'],
            },
          ],
        },
      ],
    });

    if (!role) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    return {
      role: {
        uuid: role.uuid,
        role_code: role.role_code,
        name: role.name,
        role_type: role.role_type,
      },
      groups: role.permissionGroups || [],
    };
  }

  static async reactivateGroup(actorContext, groupUuid) {
    await PermissionGroupService.assertGroupAdminAccess(actorContext);

    const group = await PermissionGroup.findOne({
      where: { uuid: groupUuid },
      paranoid: false,
    });

    if (!group) throw ApiError.notFound('Permission group not found', 'GROUP_NOT_FOUND');
    if (!group.deleted_at)
      throw ApiError.badRequest('Permission group is already active', 'GROUP_ACTIVE');

    await group.restore();
    return group;
  }
}

module.exports = PermissionGroupService;
