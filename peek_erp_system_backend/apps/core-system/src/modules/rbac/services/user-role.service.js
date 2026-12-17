const { UserRole, Role, User, Branch } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const HierarchyService = require('./hierarchy.service');
const RbacResolverService = require('./rbac-resolver.service');
const ScopeService = require('./scope.service');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');
const { isPlatformRoleType } = require('../constants/role-matrix');

class UserRoleService {
  /**
   * Assign a role to a user.
   * Rules:
   *  1. Actor must be above the target role in the hierarchy.
   *  2. Actor cannot assign a role equal to or above their own top role.
   *  3. The target user must exist and be active.
   *  4. No duplicate active assignments (per user+role+branch).
   *
   * @param {object} actorContext - { userUuid, roleUuids, highestRoleType }
   * @param {object} dto - { target_user_uuid, role_uuid, branch_uuid?, expires_at? }
   */
  static async assignRole(actorContext, dto) {
    const { userUuid, roleUuids } = actorContext;
    const { target_user_uuid, role_uuid, branch_uuid = null, expires_at = null } = dto;

    // ── Target user must exist ───────────────────────────────────────────
    const targetUser = await User.findOne({ where: { uuid: target_user_uuid, is_deleted: false } });
    if (!targetUser) throw ApiError.notFound('Target user not found', 'USER_NOT_FOUND');

    // Cannot assign roles to system user
    if (targetUser.account_type === 'system') {
      throw ApiError.forbidden("Cannot modify the system user's roles", 'PROTECTED_USER');
    }

    // ── Target role must exist ───────────────────────────────────────────
    const targetRole = await Role.findOne({ where: { uuid: role_uuid, is_active: true } });
    if (!targetRole) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    // ── Privilege escalation check ───────────────────────────────────────
    // super_admin+ can assign any non-system role; lower actors must be a proper ancestor.
    const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
      roleUuids,
      'super_admin',
    );
    const canManage =
      actorIsSuperAdminOrHigher || (await HierarchyService.canManageRole(roleUuids, role_uuid));
    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot assign a role that is at or above your own level in the hierarchy',
        'PRIVILEGE_ESCALATION',
      );
    }

    // Cannot assign built-in roles that are protected without proper hierarchy check
    if (targetRole.role_type === 'system') {
      throw ApiError.forbidden('Cannot assign the system role to any user', 'PROTECTED_ROLE');
    }

    // ── Tenant scope ─────────────────────────────────────────────────────
    const businessUuid = await UserRoleService.resolveAssignmentBusiness(
      actorContext,
      targetUser,
      targetRole,
      { branch_uuid, business_uuid: dto.business_uuid },
    );

    // ── Duplicate check ──────────────────────────────────────────────────
    const existing = await UserRole.findOne({
      where: {
        user_uuid: target_user_uuid,
        role_uuid: role_uuid,
        branch_uuid: branch_uuid || null,
        is_active: true,
        is_deleted: false,
      },
    });
    if (existing) {
      throw ApiError.conflict('User already has this role assignment', 'ROLE_ALREADY_ASSIGNED');
    }

    // The first business role of an unassigned user makes them a user of this business
    const joins = Boolean(businessUuid) && targetUser.business_uuid !== businessUuid;
    if (joins && targetUser.status === 'active') await SubscriptionAccess.assertRoomForUser(businessUuid);

    // A revoked assignment stays as an inactive row, and (user, role, branch) is unique —
    // so re-granting must reactivate that row instead of inserting a duplicate.
    const revoked = await UserRole.findOne({
      where: { user_uuid: target_user_uuid, role_uuid, branch_uuid: branch_uuid || null },
    });
    const created = revoked
      ? await revoked.update({
          is_active: true,
          is_deleted: false,
          expires_at,
          assigned_by: userUuid,
          assigned_at: new Date(),
        })
      : await UserRole.create({
          user_uuid: target_user_uuid,
          role_uuid,
          branch_uuid,
          expires_at,
          assigned_by: userUuid,
          is_active: true,
          is_deleted: false,
        });
    if (joins) {
      await targetUser.update({ business_uuid: businessUuid }, { userId: userUuid });
    }
    // The new role must apply now, not when the cached RBAC context expires.
    RbacResolverService.invalidateUser(target_user_uuid);
    return created;
  }

  /**
   * Work out (and validate) which business an assignment belongs to.
   *  - platform roles (super_admin/admin) only go to platform users, only from the platform;
   *  - business roles need a business: the actor's own one for business actors, or the
   *    target's / given business for platform actors;
   *  - custom roles only within their own business; branches must belong to that business
   *    and be inside the actor's branch scope; branch managers need a branch.
   * @returns {Promise<string|null>} business uuid for business roles, null for platform roles
   */
  static async resolveAssignmentBusiness(actor, targetUser, targetRole, { branch_uuid, business_uuid }) {
    const actorIsPlatform = ScopeService.isPlatform(actor);
    await ScopeService.assertUserManageable(actor, targetUser, { allowUnlinked: true });

    if (isPlatformRoleType(targetRole.role_type)) {
      if (!actorIsPlatform) {
        throw ApiError.forbidden('Platform roles can only be granted by the platform', 'PROTECTED_ROLE');
      }
      if (targetUser.business_uuid) {
        throw ApiError.forbidden(
          'Business staff cannot hold platform roles',
          'PLATFORM_ROLE_FOR_BUSINESS_USER',
        );
      }
      return null;
    }

    if (!ScopeService.isRoleVisible(actor, targetRole)) {
      throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');
    }

    let business = null;
    if (actorIsPlatform) {
      const branchBusiness = branch_uuid
        ? (await Branch.findByPk(branch_uuid, { attributes: ['business_uuid'] }))?.business_uuid
        : null;
      business = targetUser.business_uuid || business_uuid || branchBusiness || null;
      if (!business) {
        throw ApiError.badRequest(
          'business_uuid (or a branch_uuid) is required to give a business role',
          'BUSINESS_REQUIRED',
        );
      }
      if (targetUser.business_uuid && business_uuid && business_uuid !== targetUser.business_uuid) {
        throw ApiError.conflict('User already belongs to another business', 'USER_OUT_OF_SCOPE');
      }
    } else {
      business = ScopeService.requireBusiness(actor);
    }

    if (targetRole.business_uuid && targetRole.business_uuid !== business) {
      throw ApiError.forbidden('This role belongs to another business', 'ROLE_OUT_OF_SCOPE');
    }

    if (branch_uuid) {
      const branch = await Branch.findByPk(branch_uuid, { attributes: ['business_uuid'] });
      if (!branch || branch.business_uuid !== business) {
        throw ApiError.forbidden('Branch is not part of this business', 'BRANCH_OUT_OF_SCOPE');
      }
      await ScopeService.assertBranchInScope(actor, branch_uuid);
    } else {
      if (targetRole.role_type === 'branch_manager') {
        throw ApiError.badRequest('A branch manager needs a branch_uuid', 'BRANCH_REQUIRED');
      }
      if (!actorIsPlatform && !actor.businessWide) {
        throw ApiError.badRequest('Choose one of your branches for this role', 'BRANCH_REQUIRED');
      }
    }
    return business;
  }

  /**
   * Revoke a role from a user.
   * Actor must be above the role being revoked.
   * @param {object} actorContext
   * @param {object} dto - { target_user_uuid, role_uuid, branch_uuid? }
   */
  static async revokeRole(actorContext, dto) {
    const { roleUuids } = actorContext;
    const { target_user_uuid, role_uuid, branch_uuid = null } = dto;

    const targetRole = await Role.findByPk(role_uuid);
    if (!targetRole) throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');

    if (targetRole.role_type === 'system') {
      throw ApiError.forbidden('Cannot revoke the system role', 'PROTECTED_ROLE');
    }

    const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
      roleUuids,
      'super_admin',
    );
    const canManage =
      actorIsSuperAdminOrHigher || (await HierarchyService.canManageRole(roleUuids, role_uuid));
    if (!canManage) {
      throw ApiError.forbidden(
        'Cannot revoke a role that is at or above your own level',
        'PRIVILEGE_ESCALATION',
      );
    }

    const assignment = await UserRole.findOne({
      where: {
        user_uuid: target_user_uuid,
        role_uuid: role_uuid,
        branch_uuid: branch_uuid || null,
        is_active: true,
        is_deleted: false,
      },
    });

    if (!assignment) {
      throw ApiError.notFound('Role assignment not found', 'ASSIGNMENT_NOT_FOUND');
    }

    const targetUser = await User.findByPk(target_user_uuid);
    if (!targetUser) throw ApiError.notFound('Target user not found', 'USER_NOT_FOUND');
    if (!ScopeService.isRoleVisible(actorContext, targetRole)) {
      throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');
    }
    await ScopeService.assertUserManageable(actorContext, targetUser);
    if (!ScopeService.isPlatform(actorContext)) {
      if (assignment.branch_uuid) {
        await ScopeService.assertBranchInScope(actorContext, assignment.branch_uuid);
      } else if (!actorContext.businessWide) {
        throw ApiError.forbidden(
          'Business-wide assignments can only be changed by the owner',
          'BRANCH_OUT_OF_SCOPE',
        );
      }
    }

    await assignment.update({ is_active: false, is_deleted: true });
    RbacResolverService.invalidateUser(target_user_uuid);
    return { message: 'Role revoked successfully' };
  }

  /**
   * Get all active role assignments for a user, including role + permissions.
   * @param {object} actorContext
   * @param {string} targetUserUuid
   */
  static async getUserRoles(actorContext, targetUserUuid) {
    const { roleUuids: actorRoleUuids } = actorContext;

    // Actor must be able to manage at least one of the target user's roles,
    // OR the actor is viewing their own assignments, OR the actor is super_admin+.
    if (actorContext.userUuid !== targetUserUuid && !ScopeService.isPlatform(actorContext)) {
      const target = await User.findByPk(targetUserUuid, { attributes: ['business_uuid'] });
      if (!target || target.business_uuid !== actorContext.businessUuid) {
        throw ApiError.forbidden('This user belongs to another business', 'USER_OUT_OF_SCOPE');
      }
    }

    if (actorContext.userUuid !== targetUserUuid) {
      const actorIsSuperAdminOrHigher = await HierarchyService.hasMinimumRoleType(
        actorRoleUuids,
        'super_admin',
      );

      if (!actorIsSuperAdminOrHigher) {
        const targetAssignments = await UserRole.findAll({
          where: { user_uuid: targetUserUuid, is_active: true, is_deleted: false },
          attributes: ['role_uuid'],
        });
        const targetRoleUuids = targetAssignments.map((a) => a.role_uuid);

        let canView = false;
        for (const trUuid of targetRoleUuids) {
          if (await HierarchyService.canManageRole(actorRoleUuids, trUuid)) {
            canView = true;
            break;
          }
        }

        if (!canView && targetRoleUuids.length > 0) {
          throw ApiError.forbidden(
            'Cannot view roles of a user above your level',
            'RBAC_HIERARCHY_VIOLATION',
          );
        }
      }
    }

    return UserRole.findAll({
      where: { user_uuid: targetUserUuid, is_active: true, is_deleted: false },
      include: [
        {
          association: 'role',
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
                  where: { is_active: true, is_deleted: false },
                  required: false,
                  through: { attributes: [] },
                },
              ],
            },
          ],
        },
        { association: 'branch', attributes: ['uuid', 'name'] },
      ],
    });
  }

  /**
   * Get effective permissions for a user (flat Set).
   * @param {string} userUuid
   * @returns {Promise<Set<string>>}
   */
  static async getEffectivePermissions(userUuid) {
    const assignments = await UserRole.findAll({
      where: { user_uuid: userUuid, is_active: true, is_deleted: false },
      include: [
        {
          association: 'role',
          where: { is_active: true },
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
                  where: { is_active: true, is_deleted: false },
                  required: false,
                  through: { attributes: [] },
                },
              ],
            },
          ],
        },
      ],
    });

    const permissions = new Set();
    for (const a of assignments) {
      for (const p of a.role?.permissions || []) {
        permissions.add(p.permission_code);
      }
      for (const group of a.role?.permissionGroups || []) {
        for (const p of group.permissions || []) {
          permissions.add(p.permission_code);
        }
      }
    }
    return permissions;
  }

  /**
   * List active role assignments, optionally filtered.
   * Visibility matches getUserRoles: the actor sees their own assignments and
   * assignments of roles below them in the hierarchy.
   * @param {object} actorContext
   * @param {object} filters - { user_uuid?, role_uuid?, branch_uuid? }
   */
  static async listAssignments(actorContext, filters = {}) {
    const { userUuid, roleUuids } = actorContext;
    const where = { is_active: true, is_deleted: false };
    if (filters.user_uuid) where.user_uuid = filters.user_uuid;
    if (filters.role_uuid) where.role_uuid = filters.role_uuid;
    if (filters.branch_uuid) where.branch_uuid = filters.branch_uuid;

    const assignments = await UserRole.findAll({
      where,
      include: [
        { association: 'role', attributes: ['uuid', 'name', 'role_code', 'role_type'] },
        {
          association: 'user',
          attributes: ['uuid', 'username', 'email', 'first_name', 'last_name', 'business_uuid'],
          ...(ScopeService.isPlatform(actorContext)
            ? {}
            : { where: { business_uuid: actorContext.businessUuid || null }, required: true }),
        },
        { association: 'branch', attributes: ['uuid', 'name'] },
      ],
      order: [['created_at', 'DESC']],
    });

    const canManageCache = new Map();
    const visible = [];
    for (const assignment of assignments) {
      if (assignment.user_uuid === userUuid) {
        visible.push(assignment);
        continue;
      }
      if (!canManageCache.has(assignment.role_uuid)) {
        canManageCache.set(
          assignment.role_uuid,
          await HierarchyService.canManageRole(roleUuids, assignment.role_uuid),
        );
      }
      if (canManageCache.get(assignment.role_uuid)) visible.push(assignment);
    }
    return visible;
  }

  /**
   * Revoke a role assignment by its uuid (same rules as revokeRole).
   * @param {object} actorContext
   * @param {string} assignmentUuid
   */
  static async revokeAssignment(actorContext, assignmentUuid) {
    const assignment = await UserRole.findOne({
      where: { uuid: assignmentUuid, is_active: true, is_deleted: false },
    });
    if (!assignment) {
      throw ApiError.notFound('Role assignment not found', 'ASSIGNMENT_NOT_FOUND');
    }

    return UserRoleService.revokeRole(actorContext, {
      target_user_uuid: assignment.user_uuid,
      role_uuid: assignment.role_uuid,
      branch_uuid: assignment.branch_uuid,
    });
  }
}

module.exports = UserRoleService;
