'use strict';

const { Branch, Role, UserRole } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const HierarchyService = require('./hierarchy.service');
const {
  isPlatformOnly,
  isBusinessOperation,
  isPlatformRoleType,
} = require('../constants/role-matrix');
const { ROLE_TYPE_PRIORITY } = require('./hierarchy.service');

/**
 * Tenant + grant rules shared by the RBAC, user and business services.
 *
 * Platform actors (system / super_admin / admin) work across businesses but may not be
 * given business operations. Everyone else is confined to their own business, and a
 * branch-limited actor (e.g. a branch manager) to their own branch(es).
 */
class ScopeService {
  static isPlatform(actor) {
    return !!actor?.isPlatform || isPlatformRoleType(actor?.highestRoleType);
  }

  /** The business a non-platform actor works in; throws if they have none. */
  static requireBusiness(actor) {
    if (!actor.businessUuid) {
      throw ApiError.forbidden('Your account is not linked to a business', 'NO_BUSINESS_SCOPE');
    }
    return actor.businessUuid;
  }

  static assertBusinessInScope(actor, businessUuid) {
    if (ScopeService.isPlatform(actor)) return;
    if (!businessUuid || businessUuid !== ScopeService.requireBusiness(actor)) {
      throw ApiError.forbidden('This business is outside your access', 'BUSINESS_OUT_OF_SCOPE');
    }
  }

  /** Branch must belong to the actor's business and, for branch-limited actors, be theirs. */
  static async assertBranchInScope(actor, branchUuid) {
    if (ScopeService.isPlatform(actor) || !branchUuid) return;
    const branch = await Branch.findByPk(branchUuid, { attributes: ['uuid', 'business_uuid'] });
    if (!branch || branch.business_uuid !== ScopeService.requireBusiness(actor)) {
      throw ApiError.forbidden('This branch is outside your business', 'BRANCH_OUT_OF_SCOPE');
    }
    if (!actor.businessWide && !actor.branchUuids.includes(branchUuid)) {
      throw ApiError.forbidden('This branch is outside your access', 'BRANCH_OUT_OF_SCOPE');
    }
  }

  /**
   * Non-platform actors may only change custom roles that belong to their business.
   * Built-in roles (owner, branch_manager, …) are defined by the platform.
   */
  static assertRoleEditable(actor, role) {
    if (ScopeService.isPlatform(actor)) return;
    if (role.role_type !== 'custom') {
      throw ApiError.forbidden(
        'Built-in roles can only be changed by the platform (super admin)',
        'BUILT_IN_ROLE',
      );
    }
    if (role.business_uuid !== ScopeService.requireBusiness(actor)) {
      throw ApiError.forbidden('This role belongs to another business', 'ROLE_OUT_OF_SCOPE');
    }
  }

  /** A role is visible to a non-platform actor if it is built-in or belongs to their business. */
  static isRoleVisible(actor, role) {
    if (ScopeService.isPlatform(actor)) return true;
    return !role.business_uuid || role.business_uuid === actor.businessUuid;
  }

  /**
   * Grant rules for adding permissions to a role:
   *  - platform-only codes can never be granted to a business role;
   *  - business operations can never be granted to a platform role;
   *  - a non-platform actor can only grant codes they hold themselves.
   */
  static assertCanGrant(actor, role, permissionCodes) {
    const codes = permissionCodes.map((c) => String(c).toUpperCase());
    const targetIsPlatform = isPlatformRoleType(role.role_type);

    if (targetIsPlatform) {
      const ops = codes.filter(isBusinessOperation);
      if (ops.length) {
        throw ApiError.forbidden(
          `Platform roles cannot hold business operations: ${ops.slice(0, 5).join(', ')}`,
          'PLATFORM_ROLE_NO_BUSINESS_OPS',
        );
      }
    } else {
      const platformOnly = codes.filter(isPlatformOnly);
      if (platformOnly.length) {
        throw ApiError.forbidden(
          `These permissions are reserved for the platform: ${platformOnly.slice(0, 5).join(', ')}`,
          'PLATFORM_ONLY_PERMISSION',
        );
      }
    }

    if (!ScopeService.isPlatform(actor)) {
      const held = new Set([...(actor.permissions || [])].map((c) => String(c).toUpperCase()));
      const notHeld = codes.filter((c) => !held.has(c));
      if (notHeld.length) {
        throw ApiError.forbidden(
          `You can only grant permissions you hold yourself. Missing: ${notHeld.slice(0, 5).join(', ')}`,
          'GRANT_NOT_HELD',
        );
      }
    }
  }

  /** Highest built-in priority among a user's active roles (lower = more authority). */
  static async userTopPriority(userUuid) {
    const assignments = await UserRole.findAll({
      where: { user_uuid: userUuid, is_active: true, is_deleted: false },
      attributes: ['role_uuid'],
      include: [{ association: 'role', attributes: ['role_type'] }],
    });
    if (!assignments.length) return Infinity;
    return Math.min(...assignments.map((a) => ROLE_TYPE_PRIORITY[a.role?.role_type] ?? 99));
  }

  /**
   * A non-platform actor may only manage a user who is in their business and strictly
   * below them (an owner can't manage another owner; a branch manager can't touch the
   * owner or another branch manager). Branch-limited actors only manage users of their
   * branch(es). Platform accounts are never manageable from a business.
   */
  static async assertUserManageable(actor, targetUser, { allowUnlinked = false } = {}) {
    if (targetUser.account_type === 'system') {
      throw ApiError.forbidden('Cannot manage the system account', 'PROTECTED_USER');
    }
    const targetPriority = await ScopeService.userTopPriority(targetUser.uuid);

    if (ScopeService.isPlatform(actor)) {
      const actorPriority = ROLE_TYPE_PRIORITY[actor.highestRoleType] ?? 99;
      if (actor.userUuid !== targetUser.uuid && targetPriority <= actorPriority) {
        throw ApiError.forbidden('Cannot manage a user at or above your level', 'PRIVILEGE_ESCALATION');
      }
      return;
    }

    const business = ScopeService.requireBusiness(actor);
    const unlinked = !targetUser.business_uuid;
    if (!(targetUser.business_uuid === business || (allowUnlinked && unlinked && targetPriority === Infinity))) {
      throw ApiError.forbidden('This user belongs to another business', 'USER_OUT_OF_SCOPE');
    }

    const actorPriority = ROLE_TYPE_PRIORITY[actor.highestRoleType] ?? 99;
    if (targetPriority <= actorPriority) {
      throw ApiError.forbidden('Cannot manage a user at or above your level', 'PRIVILEGE_ESCALATION');
    }

    if (!actor.businessWide && targetPriority !== Infinity) {
      const targetBranches = await UserRole.findAll({
        where: { user_uuid: targetUser.uuid, is_active: true, is_deleted: false },
        attributes: ['branch_uuid'],
      });
      const outside = targetBranches.some(
        (a) => !a.branch_uuid || !actor.branchUuids.includes(a.branch_uuid),
      );
      if (outside) {
        throw ApiError.forbidden('This user works outside your branch', 'USER_OUT_OF_SCOPE');
      }
    }
  }

  /** The built-in branch_manager role — parent of every business custom role. */
  static async branchManagerRole() {
    return Role.findOne({ where: { role_type: 'branch_manager' }, order: [['priority', 'ASC']] });
  }
}

module.exports = ScopeService;
