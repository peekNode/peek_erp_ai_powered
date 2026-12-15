const { Role, RolesHierarchy } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const HierarchyService = require('./hierarchy.service');
const { BUILT_IN_ROLE_TYPES } = require('./hierarchy.service');
const ScopeService = require('./scope.service');
const RbacResolverService = require('./rbac-resolver.service');

/**
 * Business rules for Role creation per actor role type.
 * keys = actor's highest role_type, value = allowed role_types the actor can create
 */
const CREATION_ALLOWED = {
  system: ['super_admin'],
  super_admin: ['admin', 'owner', 'branch_manager', 'custom'],
  admin: ['owner', 'branch_manager', 'custom'],
  // Built-in role definitions belong to the platform; businesses only create custom roles.
  owner: ['custom'],
  branch_manager: ['custom'],
};

const PROTECTED_ROLE_CODES = [
  'ROLE-00000001',
  'ROLE-00000002',
  'ROLE-00000003',
  'ROLE-00000004',
  'ROLE-00000005',
];

class RoleService {
  static permissionInclude() {
    return [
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
            where: { is_active: true, is_deleted: false },
            required: false,
            through: { attributes: [] },
          },
        ],
      },
    ];
  }

  /**
   * Create a new role.
   * @param {object} actorContext - { userUuid, roleUuids, highestRoleType }
   * @param {object} dto - { name, description, role_type, parent_role_uuid }
   */
  static async createRole(actorContext, dto) {
    const { userUuid, roleUuids, highestRoleType } = actorContext;
    const { name, description, role_type = 'custom' } = dto;
    let { parent_role_uuid } = dto;
    const isPlatform = ScopeService.isPlatform(actorContext);

    // Business actors create custom roles for their own business; every such role sits
    // under the built-in branch_manager so both the owner and branch managers are above it.
    let business_uuid = isPlatform ? dto.business_uuid || null : null;
    if (!isPlatform) {
      business_uuid = ScopeService.requireBusiness(actorContext);
      const bm = await ScopeService.branchManagerRole();
      if (!bm) throw ApiError.notFound('branch_manager role missing', 'ROLE_NOT_FOUND');
      parent_role_uuid = bm.uuid;
    }

    // ── Validate actor can create this role type ─────────────────────────
    const allowed = CREATION_ALLOWED[highestRoleType] || [];
    if (!allowed.includes(role_type)) {
      throw ApiError.forbidden(
        `A ${highestRoleType} cannot create a ${role_type} role`,
        'RBAC_HIERARCHY_VIOLATION',
      );
    }

    // ── Validate parent role hierarchy ───────────────────────────────────
    if (parent_role_uuid) {
      const parentRole = await Role.findByPk(parent_role_uuid);
      if (!parentRole || !parentRole.is_active) {
        throw ApiError.notFound('Parent role not found', 'ROLE_NOT_FOUND');
      }

      // Actor must be above the parent role (or be the parent)
      const actorAboveParent = await HierarchyService.canManageRole(roleUuids, parent_role_uuid);
      const actorIsParent = roleUuids.includes(parent_role_uuid);

      if (!actorAboveParent && !actorIsParent) {
        throw ApiError.forbidden(
          'Cannot set a parent role that is above or equal to your own level',
          'RBAC_HIERARCHY_VIOLATION',
        );
      }

      // (A brand-new role has no descendants, so it can't close a cycle; the real
      // parent→child check runs after creation below. Checking parent→parent here
      // always reported a cycle and made every parented role creation fail.)
    }

    // ── Check Duplicate Name & Soft-Deleted ─────────────────────────────
    // Names are unique per business (built-in / platform roles share the global namespace)
    const existingRole = await Role.findOne({
      where: { name: name.trim(), business_uuid },
      paranoid: false,
    });

    if (existingRole) {
      if (existingRole.deleted_at) {
        throw ApiError.conflict(
          'A role with this name exists but is inactive',
          'ROLE_DELETED_EXISTS',
          { uuid: existingRole.uuid },
        );
      }
      throw ApiError.conflict('Role with this name already exists', 'ROLE_DUPLICATE');
    }

    // ── Create the role ──────────────────────────────────────────────────
    const newRole = await Role.create(
      { name: name.trim(), description, role_type, business_uuid, created_by: userUuid },
      { userId: userUuid },
    );

    // ── Create hierarchy entry if parent provided ────────────────────────
    if (parent_role_uuid) {
      // Check adding parent→newRole wouldn't create cycle
      if (await HierarchyService.wouldCreateCycle(parent_role_uuid, newRole.uuid)) {
        await newRole.destroy({ userId: userUuid });
        throw ApiError.badRequest('Hierarchy cycle detected', 'HIERARCHY_CYCLE');
      }

      await RolesHierarchy.create({
        parent_role_uuid,
        child_role_uuid: newRole.uuid,
        created_by: userUuid,
      });
    }

    return newRole;
  }

  /**
   * List roles visible to the actor (all roles at or below their level).
   * @param {object} actorContext - { roleUuids, highestRoleType }
   * @param {object} filters - { is_active, role_type, search }
   */
  static async listRoles(actorContext, filters = {}) {
    const { roleUuids, highestRoleType } = actorContext;

    // Super admins should be able to view all roles even if the gateway forwarded
    // only role *types* (and not role UUIDs), which would otherwise make the
    // hierarchy-based "visibleUuids" set empty.
    if (highestRoleType === 'system' || highestRoleType === 'super_admin') {
      const where = {};
      if (filters.is_active !== undefined)
        where.is_active = filters.is_active === 'true' || filters.is_active === true;
      if (filters.role_type) where.role_type = filters.role_type;
      if (filters.search) where.name = { [Op.iLike]: `%${filters.search}%` };

      return Role.findAll({
        where,
        include: RoleService.permissionInclude(),
        order: [
          ['priority', 'ASC'],
          ['name', 'ASC'],
        ],
      });
    }

    // Collect all descendant role UUIDs across actor's roles
    const visibleUuids = new Set();
    for (const uuid of roleUuids) {
      visibleUuids.add(uuid);
      const descendants = await HierarchyService.getDescendants(uuid);
      descendants.forEach((d) => visibleUuids.add(d));
    }

    // Built-in roles below the actor + custom roles of the actor's own business only
    const where = {
      uuid: { [Op.in]: [...visibleUuids] },
      [Op.or]: [{ business_uuid: null }, { business_uuid: actorContext.businessUuid || null }],
    };
    if (filters.is_active !== undefined)
      where.is_active = filters.is_active === 'true' || filters.is_active === true;
    if (filters.role_type) where.role_type = filters.role_type;
    if (filters.search) where.name = { [Op.iLike]: `%${filters.search}%` };

    return Role.findAll({
      where,
      include: RoleService.permissionInclude(),
      order: [
        ['priority', 'ASC'],
        ['name', 'ASC'],
      ],
    });
  }

  /**
   * Get a single role with permissions.
   * @param {object} actorContext
   * @param {string} roleUuid
   */
  static async getRole(actorContext, roleUuid) {
    const role = await Role.findOne({
      where: { uuid: roleUuid },
      include: RoleService.permissionInclude(),
    });

    if (!role || !ScopeService.isRoleVisible(actorContext, role)) {
      throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');
    }

    const canAccess = await HierarchyService.canManageRole(actorContext.roleUuids, roleUuid);
    const isOwnRole = actorContext.roleUuids.includes(roleUuid);
    if (!canAccess && !isOwnRole) {
      throw ApiError.forbidden(
        'Cannot view this role — it is above your access level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }

    return role;
  }

  /**
   * Update a role.
   * @param {object} actorContext
   * @param {string} roleUuid
   * @param {object} dto - { name, description, is_active }
   */
  static async updateRole(actorContext, roleUuid, dto) {
    const role = await Role.findByPk(roleUuid);
    if (!role || role.deleted_at) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    // Cannot modify system role
    if (role.role_type === 'system') {
      throw ApiError.forbidden('Cannot modify the system role', 'PROTECTED_ROLE');
    }
    ScopeService.assertRoleEditable(actorContext, role);

    // Actor must be above the target role
    const canManage = await HierarchyService.canManageRole(actorContext.roleUuids, roleUuid);
    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot modify a role at or above your level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }

    // Cannot change role_type of built-in roles
    if (
      BUILT_IN_ROLE_TYPES.includes(role.role_type) &&
      dto.role_type &&
      dto.role_type !== role.role_type
    ) {
      throw ApiError.forbidden('Cannot change the role_type of a built-in role', 'PROTECTED_ROLE');
    }

    const { name, description, is_active } = dto;
    await role.update({ name, description, is_active }, { userId: actorContext.userUuid });
    RbacResolverService.invalidateAll(); // is_active affects everyone holding the role
    return role.reload({ include: RoleService.permissionInclude() });
  }

  /**
   * Delete (soft) a role.
   * @param {object} actorContext
   * @param {string} roleUuid
   */
  static async deleteRole(actorContext, roleUuid) {
    const role = await Role.findByPk(roleUuid);
    if (!role || role.deleted_at) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    if (PROTECTED_ROLE_CODES.includes(role.role_code)) {
      throw ApiError.forbidden('Cannot delete a built-in role', 'PROTECTED_ROLE');
    }
    ScopeService.assertRoleEditable(actorContext, role);

    const canManage = await HierarchyService.canManageRole(actorContext.roleUuids, roleUuid);
    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot delete a role at or above your level',
        'RBAC_HIERARCHY_VIOLATION',
      );
    }

    // Check no active users are assigned to this role
    const { UserRole } = require('../../../models');
    const activeAssignments = await UserRole.count({
      where: { role_uuid: roleUuid, is_active: true, is_deleted: false },
    });
    if (activeAssignments > 0) {
      throw ApiError.conflict(
        `Cannot delete role — ${activeAssignments} user(s) still assigned`,
        'ROLE_IN_USE',
      );
    }

    await role.destroy({ userId: actorContext.userUuid });
    return { message: 'Role deleted successfully', uuid: roleUuid };
  }

  /**
   * Reactivate a soft-deleted role.
   * @param {object} actorContext
   * @param {string} roleUuid
   */
  static async reactivateRole(actorContext, roleUuid) {
    const role = await Role.findOne({
      where: { uuid: roleUuid },
      paranoid: false,
    });

    if (!role) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');
    if (!role.deleted_at) throw ApiError.badRequest('Role is already active', 'ROLE_ACTIVE');

    // Actor must be above or equal in hierarchy rights to restore it.
    // Usually only the creator or super_admin could see it anyway, but we check.
    const allowed = await HierarchyService.hasMinimumRoleType(
      actorContext.roleUuids,
      'super_admin',
    );
    if (!allowed) {
      throw ApiError.forbidden(
        'Only super_admin or higher can restore roles',
        'RBAC_INSUFFICIENT_ROLE',
      );
    }

    await role.restore({ userId: actorContext.userUuid });
    await role.update(
      { is_active: true, is_deleted: false, deleted_by: null, updated_by: actorContext.userUuid },
      { userId: actorContext.userUuid, paranoid: false },
    );

    return role.reload({ include: RoleService.permissionInclude() });
  }
}

module.exports = RoleService;
