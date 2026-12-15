const { UserRole, Role, User } = require('../../../models');
const { Op } = require('sequelize');
const HierarchyService = require('./hierarchy.service');
const { isPlatformRoleType } = require('../constants/role-matrix');

/**
 * Resolves RBAC context for a given user — their active roles and flat permissions set.
 */
class RbacResolverService {
  static cache = new Map();

  static CACHE_TTL_MS = Number(process.env.RBAC_CACHE_TTL_MS || 30000);

  static getCached(userUuid) {
    const cached = RbacResolverService.cache.get(userUuid);
    if (!cached) return null;
    if (cached.expiresAt < Date.now()) {
      RbacResolverService.cache.delete(userUuid);
      return null;
    }
    return cached.value;
  }

  static setCache(userUuid, value) {
    RbacResolverService.cache.set(userUuid, {
      value,
      expiresAt: Date.now() + RbacResolverService.CACHE_TTL_MS,
    });
  }

  static invalidateUser(userUuid) {
    if (!userUuid) return;
    RbacResolverService.cache.delete(userUuid);
  }

  /**
   * Get all active role UUIDs assigned to a user.
   * @param {string} userUuid
   * @returns {Promise<string[]>}
   */
  static async getUserRoleUuids(userUuid) {
    const userRoles = await UserRole.findAll({
      where: { user_uuid: userUuid, is_active: true, is_deleted: false },
      attributes: ['role_uuid'],
    });
    return userRoles.map((ur) => ur.role_uuid);
  }

  /**
   * Get active roles with their full data (including role_type and priority).
   * @param {string} userUuid
   * @returns {Promise<Role[]>}
   */
  static async getUserRoles(userUuid) {
    const roleUuids = await RbacResolverService.getUserRoleUuids(userUuid);
    if (!roleUuids.length) return [];

    return Role.findAll({
      where: { uuid: { [Op.in]: roleUuids }, is_active: true },
      include: [
        {
          association: 'permissions',
          where: { is_active: true, is_deleted: false },
          required: false,
          attributes: ['uuid', 'permission_code', 'module', 'resource', 'action'],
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
              attributes: ['uuid', 'permission_code', 'module', 'resource', 'action'],
              through: { attributes: [] },
            },
          ],
        },
      ],
    });
  }

  /**
   * Get the flat set of all effective permission codes for a user across all their roles.
   * @param {string} userUuid
   * @returns {Promise<Set<string>>}
   */
  static async getUserEffectivePermissions(userUuid) {
    const roles = await RbacResolverService.getUserRoles(userUuid);
    const permissions = new Set();
    for (const role of roles) {
      for (const perm of role.permissions || []) {
        permissions.add(perm.permission_code);
      }
      for (const group of role.permissionGroups || []) {
        for (const perm of group.permissions || []) {
          permissions.add(perm.permission_code);
        }
      }
    }
    return permissions;
  }

  /**
   * Get an array of role type strings for a user (e.g. ['admin', 'owner']).
   * @param {string} userUuid
   * @returns {Promise<string[]>}
   */
  static async getUserRoleTypes(userUuid) {
    const roles = await RbacResolverService.getUserRoles(userUuid);
    return [...new Set(roles.map((r) => r.role_type))];
  }

  static async resolveUserContext(userUuid) {
    if (!userUuid) {
      return {
        userUuid: null,
        roleUuids: [],
        roleTypes: [],
        highestRoleType: null,
        permissions: new Set(),
        isPlatform: false,
        businessUuid: null,
        businessWide: false,
        branchUuids: [],
      };
    }

    const cached = RbacResolverService.getCached(userUuid);
    if (cached) return cached;

    const scope = await RbacResolverService.resolveTenantScope(userUuid);

    const roleUuids = await RbacResolverService.getUserRoleUuids(userUuid);
    if (!roleUuids.length) {
      const emptyCtx = {
        userUuid,
        roleUuids: [],
        roleTypes: [],
        highestRoleType: null,
        permissions: new Set(),
        isPlatform: false,
        ...scope,
      };
      RbacResolverService.setCache(userUuid, emptyCtx);
      return emptyCtx;
    }

    const roles = await RbacResolverService.getUserRoles(userUuid);
    const roleTypes = [...new Set(roles.map((r) => r.role_type))];
    const highestRoleType = await HierarchyService.getHighestRoleType(roleUuids);

    const permissions = new Set();
    for (const role of roles) {
      for (const perm of role.permissions || []) permissions.add(perm.permission_code);
      for (const group of role.permissionGroups || []) {
        for (const perm of group.permissions || []) permissions.add(perm.permission_code);
      }
    }

    const resolved = {
      userUuid,
      roleUuids,
      roleTypes,
      highestRoleType,
      permissions,
      isPlatform: isPlatformRoleType(highestRoleType),
      ...scope,
    };
    RbacResolverService.setCache(userUuid, resolved);
    return resolved;
  }

  /**
   * Tenant scope of a user:
   *  - businessUuid: the business they belong to (null for platform accounts)
   *  - businessWide: true when any active business role is not tied to a branch
   *    (owner, or a custom role granted business-wide)
   *  - branchUuids:  branches they are limited to when not businessWide
   */
  static async resolveTenantScope(userUuid) {
    const user = await User.findByPk(userUuid, { attributes: ['uuid', 'business_uuid'] });
    const assignments = await UserRole.findAll({
      where: { user_uuid: userUuid, is_active: true, is_deleted: false },
      attributes: ['branch_uuid'],
      include: [{ association: 'role', attributes: ['role_type'], where: { is_active: true } }],
    });
    const businessAssignments = assignments.filter((a) => !isPlatformRoleType(a.role?.role_type));
    return {
      businessUuid: user?.business_uuid || null,
      businessWide: businessAssignments.some((a) => !a.branch_uuid),
      branchUuids: [...new Set(businessAssignments.map((a) => a.branch_uuid).filter(Boolean))],
    };
  }

  /** Drop every cached context — used when a role's permissions change. */
  static invalidateAll() {
    RbacResolverService.cache.clear();
  }
}

module.exports = RbacResolverService;
