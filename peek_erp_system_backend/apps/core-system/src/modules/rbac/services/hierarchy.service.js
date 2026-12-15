const { RolesHierarchy, Role } = require('../../../models');
const { Op } = require('sequelize');

/**
 * Hierarchy constants — lower priority = higher authority.
 * system=0 > super_admin=1 > admin=2 > owner=3 > branch_manager=4 > custom=5+
 */
const BUILT_IN_ROLE_TYPES = ['system', 'super_admin', 'admin', 'owner', 'branch_manager'];

const ROLE_TYPE_PRIORITY = {
  system: 0,
  super_admin: 1,
  admin: 2,
  owner: 3,
  branch_manager: 4,
  custom: 99,
};

class HierarchyService {
  /**
   * Returns all descendant role UUIDs of the given role (direct + transitive).
   * @param {string} roleUuid
   * @returns {Promise<string[]>}
   */
  static async getDescendants(roleUuid) {
    // BFS traversal
    const visited = new Set();
    const queue = [roleUuid];

    while (queue.length > 0) {
      const current = queue.shift();
      if (visited.has(current)) continue;
      visited.add(current);

      const children = await RolesHierarchy.findAll({
        where: { parent_role_uuid: current, deleted_at: null },
        attributes: ['child_role_uuid'],
      });

      for (const child of children) {
        if (!visited.has(child.child_role_uuid)) {
          queue.push(child.child_role_uuid);
        }
      }
    }

    // Remove the starting node itself
    visited.delete(roleUuid);
    return [...visited];
  }

  /**
   * Returns all ancestor role UUIDs of the given role (direct + transitive).
   * @param {string} roleUuid
   * @returns {Promise<string[]>}
   */
  static async getAncestors(roleUuid) {
    const visited = new Set();
    const queue = [roleUuid];

    while (queue.length > 0) {
      const current = queue.shift();
      if (visited.has(current)) continue;
      visited.add(current);

      const parents = await RolesHierarchy.findAll({
        where: { child_role_uuid: current, deleted_at: null },
        attributes: ['parent_role_uuid'],
      });

      for (const parent of parents) {
        if (!visited.has(parent.parent_role_uuid)) {
          queue.push(parent.parent_role_uuid);
        }
      }
    }

    visited.delete(roleUuid);
    return [...visited];
  }

  /**
   * Check if actorRoleUuid is a proper ancestor (above) of targetRoleUuid.
   * Also returns true for system role (priority 0) over everything.
   * @param {string} actorRoleUuid
   * @param {string} targetRoleUuid
   * @returns {Promise<boolean>}
   */
  static async isAbove(actorRoleUuid, targetRoleUuid) {
    if (actorRoleUuid === targetRoleUuid) return false;
    const descendants = await HierarchyService.getDescendants(actorRoleUuid);
    return descendants.includes(targetRoleUuid);
  }

  /**
   * Given an actor's array of role UUIDs, determine if they can manage the target role.
   * The actor must have at least one role that is a proper ancestor of the target.
   * @param {string[]} actorRoleUuids
   * @param {string} targetRoleUuid
   * @returns {Promise<boolean>}
   */
  static async canManageRole(actorRoleUuids, targetRoleUuid) {
    for (const actorRoleUuid of actorRoleUuids) {
      if (await HierarchyService.isAbove(actorRoleUuid, targetRoleUuid)) return true;
    }
    return false;
  }

  /**
   * Check if adding parent→child would create a cycle in the hierarchy.
   * @param {string} parentUuid
   * @param {string} childUuid
   * @returns {Promise<boolean>}
   */
  static async wouldCreateCycle(parentUuid, childUuid) {
    // If child is the same as parent → cycle
    if (parentUuid === childUuid) return true;
    // If parent is already a descendant of child → cycle
    const childDescendants = await HierarchyService.getDescendants(childUuid);
    return childDescendants.includes(parentUuid);
  }

  /**
   * Get the highest-priority (lowest number) role type from an actor's roles.
   * @param {string[]} actorRoleUuids
   * @returns {Promise<string>} role_type string
   */
  static async getHighestRoleType(actorRoleUuids) {
    if (!actorRoleUuids.length) return null;
    const roles = await Role.findAll({
      where: { uuid: { [Op.in]: actorRoleUuids }, is_active: true },
      attributes: ['role_type', 'priority'],
    });

    if (!roles.length) return null;

    return roles.reduce((best, r) => {
      const bestPriority = ROLE_TYPE_PRIORITY[best] ?? 99;
      const rPriority = ROLE_TYPE_PRIORITY[r.role_type] ?? r.priority ?? 99;
      return rPriority < bestPriority ? r.role_type : best;
    }, roles[0].role_type);
  }

  /**
   * Check if the actor's highest role type is above the allowed minimum role type.
   * @param {string[]} actorRoleUuids
   * @param {string} minimumRoleType - minimum role type required (e.g. 'admin')
   * @returns {Promise<boolean>}
   */
  static async hasMinimumRoleType(actorRoleUuids, minimumRoleType) {
    const highestRoleType = await HierarchyService.getHighestRoleType(actorRoleUuids);
    if (!highestRoleType) return false;

    const actorPriority = ROLE_TYPE_PRIORITY[highestRoleType] ?? 99;
    const requiredPriority = ROLE_TYPE_PRIORITY[minimumRoleType] ?? 99;

    return actorPriority <= requiredPriority;
  }
}

module.exports = HierarchyService;
module.exports.BUILT_IN_ROLE_TYPES = BUILT_IN_ROLE_TYPES;
module.exports.ROLE_TYPE_PRIORITY = ROLE_TYPE_PRIORITY;
