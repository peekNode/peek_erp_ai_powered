const { User, UserSecurity, UserRole, Role } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const PasswordService = require('../../auth/services/password.service');
const ScopeService = require('../../rbac/services/scope.service');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');

class UserService {
  /**
   * Create a new user.
   * Actor must have USER:USER:CREATE permission.
   * Optionally assign a role_uuid — hierarchy-checked.
   */
  static async createUser(actorContext, dto) {
    const { userUuid: actorUuid } = actorContext;
    const {
      email,
      password,
      username,
      first_name,
      last_name,
      account_type = 'external',
      role_uuid,
      branch_uuid,
    } = dto;

    // Staff created by a business belong to that business; platform actors may pick one.
    const business_uuid = ScopeService.isPlatform(actorContext)
      ? dto.business_uuid || null
      : ScopeService.requireBusiness(actorContext);

    // Block creating 'system' account type
    if (account_type === 'system') {
      throw ApiError.forbidden('Cannot create system accounts via API', 'FORBIDDEN_ACCOUNT_TYPE');
    }

    // Uniqueness checks
    const existing = await User.findOne({
      where: { [Op.or]: [{ email }, { username }], is_deleted: false },
    });
    if (existing) {
      const field = existing.email === email ? 'email' : 'username';
      throw ApiError.conflict(`A user with this ${field} already exists`, 'DUPLICATE_USER');
    }

    await SubscriptionAccess.assertRoomForUser(business_uuid);

    // Create user
    const newUser = await User.create(
      {
        email,
        username,
        first_name,
        last_name,
        account_type,
        business_uuid,
        created_by: actorUuid,
      },
      { userId: actorUuid },
    );

    // Create security profile (password service hashes via policy)
    const passwordHash = await PasswordService.hash(password);
    await UserSecurity.create({
      user_uuid: newUser.uuid,
      password_hash: passwordHash,
      password_change_required: true, // force change on first login
      created_by: actorUuid,
    });

    // Optionally assign role
    if (role_uuid) {
      const targetRole = await Role.findByPk(role_uuid);
      if (!targetRole || !targetRole.is_active) {
        throw ApiError.notFound('Role not found', 'ROLE_NOT_FOUND');
      }

      // Same hierarchy + tenant rules as an explicit role assignment
      const UserRoleService = require('../../rbac/services/user-role.service');
      await UserRoleService.assignRole(actorContext, {
        target_user_uuid: newUser.uuid,
        role_uuid,
        branch_uuid: branch_uuid || null,
        business_uuid,
      });

      // 🔔 Automated Notification Trigger
      const NotificationClient = require('../../../services/notification-client.service');
      const actor = await User.findByPk(actorUuid);
      const actorName = actor
        ? `${actor.first_name || ''} ${actor.last_name || ''}`.trim() || actor.username
        : 'System';
      const roleName = targetRole.name;

      let targetRolesToNotify = [];
      if (roleName === 'Admin') targetRolesToNotify = ['Super Admin'];
      else if (roleName === 'Owner') targetRolesToNotify = ['Admin', 'Super Admin'];
      else if (roleName === 'Branch Manager')
        targetRolesToNotify = ['Admin', 'Super Admin', 'Owner'];

      if (targetRolesToNotify.length > 0) {
        const notification = {
          title: 'Role Created',
          message: `${newUser.first_name || ''} ${newUser.last_name || ''} is created by ${actorName} as username ${newUser.username}`,
          channels: ['push'],
          meta: {
            event: 'user_created',
            role: roleName,
            user_uuid: newUser.uuid,
          },
        };
        NotificationClient.sendToRoles(targetRolesToNotify, notification, newUser.business_uuid);
      }
    }

    return UserService.getUser(actorContext, newUser.uuid);
  }

  /**
   * List users visible to the actor, with optional filters and pagination.
   */
  static async listUsers(actorContext, filters = {}) {
    const { page = 1, limit = 20, search, status, account_type } = filters;
    const offset = (Math.max(1, parseInt(page)) - 1) * Math.min(100, parseInt(limit));

    const where = { is_deleted: false };

    // Prevent listing system users for non-system actors
    if (actorContext.highestRoleType !== 'system') {
      where.account_type = { [Op.ne]: 'system' };
    }
    if (!ScopeService.isPlatform(actorContext)) {
      where.business_uuid = actorContext.businessUuid || null;
    }

    if (status) where.status = status;
    if (account_type) where.account_type = account_type;
    if (search) {
      where[Op.or] = [
        { email: { [Op.iLike]: `%${search}%` } },
        { username: { [Op.iLike]: `%${search}%` } },
        { first_name: { [Op.iLike]: `%${search}%` } },
        { last_name: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const { count, rows } = await User.findAndCountAll({
      where,
      include: [
        {
          association: 'userRoles',
          where: { is_active: true, is_deleted: false },
          required: false,
          include: [{ association: 'role', attributes: ['uuid', 'name', 'role_type', 'priority'] }],
        },
      ],
      order: [['created_at', 'DESC']],
      limit: Math.min(100, parseInt(limit)),
      offset,
      distinct: true,
    });

    return {
      users: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: Math.min(100, parseInt(limit)),
        pages: Math.ceil(count / Math.min(100, parseInt(limit))),
      },
    };
  }

  /**
   * Get a single user with their roles.
   */
  static async getUser(actorContext, targetUserUuid) {
    const user = await User.findOne({
      where: { uuid: targetUserUuid, is_deleted: false },
      include: [
        {
          association: 'userRoles',
          where: { is_active: true, is_deleted: false },
          required: false,
          include: [{ association: 'role' }],
        },
      ],
    });

    if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');

    // Block viewing system user from non-system actors
    if (user.account_type === 'system' && actorContext.highestRoleType !== 'system') {
      throw ApiError.forbidden('Cannot view system accounts', 'PROTECTED_USER');
    }
    if (
      !ScopeService.isPlatform(actorContext) &&
      actorContext.userUuid !== user.uuid &&
      user.business_uuid !== actorContext.businessUuid
    ) {
      throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
    }

    return user;
  }

  /**
   * Update a user's basic profile.
   */
  static async updateUser(actorContext, targetUserUuid, dto) {
    const user = await User.findOne({ where: { uuid: targetUserUuid, is_deleted: false } });
    if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');

    if (user.account_type === 'system') {
      throw ApiError.forbidden('Cannot modify system accounts', 'PROTECTED_USER');
    }
    if (actorContext.userUuid !== user.uuid) {
      await ScopeService.assertUserManageable(actorContext, user);
    }

    const { username, email, first_name, last_name, status, phone } = dto;

    // Check uniqueness for email/username changes
    if (email && email !== user.email) {
      const conflict = await User.findOne({ where: { email, is_deleted: false } });
      if (conflict) throw ApiError.conflict('Email already in use', 'DUPLICATE_EMAIL');
    }
    if (username && username !== user.username) {
      const conflict = await User.findOne({ where: { username, is_deleted: false } });
      if (conflict) throw ApiError.conflict('Username already in use', 'DUPLICATE_USERNAME');
    }

    if (status === 'active' && user.status !== 'active') {
      await SubscriptionAccess.assertRoomForUser(user.business_uuid);
    }

    await user.update(
      { username, email, first_name, last_name, status, phone },
      { userId: actorContext.userUuid },
    );
    return user.reload();
  }

  /**
   * Soft-delete a user. Cannot delete self or system users.
   */
  static async deleteUser(actorContext, targetUserUuid) {
    if (actorContext.userUuid === targetUserUuid) {
      throw ApiError.badRequest('Cannot delete your own account', 'SELF_DELETE');
    }

    const user = await User.findOne({ where: { uuid: targetUserUuid, is_deleted: false } });
    if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');

    if (user.account_type === 'system') {
      throw ApiError.forbidden('Cannot delete system accounts', 'PROTECTED_USER');
    }
    await ScopeService.assertUserManageable(actorContext, user);

    // Revoke all active role assignments
    await UserRole.update(
      { is_active: false, is_deleted: true },
      { where: { user_uuid: targetUserUuid, is_active: true } },
    );

    await user.update({ is_deleted: true }, { userId: actorContext.userUuid });
    await user.destroy({ userId: actorContext.userUuid });

    return { message: 'User deleted successfully', uuid: targetUserUuid };
  }

  /**
   * Get own profile — richer data including security info summary.
   */
  static async getMyProfile(userUuid) {
    const user = await User.findOne({
      where: { uuid: userUuid, is_deleted: false },
      include: [
        {
          association: 'userRoles',
          where: { is_active: true, is_deleted: false },
          required: false,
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
              ],
            },
          ],
        },
        {
          association: 'security',
          attributes: [
            'two_factor_enabled',
            'password_change_required',
            'last_login_at',
            'last_logout_at',
            'last_password_changed_at',
          ],
        },
      ],
    });

    if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
    return user;
  }

  /**
   * Update own profile — limited fields.
   */
  static async updateMyProfile(userUuid, dto) {
    const user = await User.findOne({ where: { uuid: userUuid, is_deleted: false } });
    if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');

    const { username, first_name, last_name, phone } = dto;

    if (username && username !== user.username) {
      const conflict = await User.findOne({ where: { username, is_deleted: false } });
      if (conflict) throw ApiError.conflict('Username already in use', 'DUPLICATE_USERNAME');
    }

    await user.update({ username, first_name, last_name, phone }, { userId: userUuid });
    return UserService.getMyProfile(userUuid);
  }
}

module.exports = UserService;
