// models/associations.js

const setupAssociations = (models) => {
  const {
    User,
    UserSecurity,
    UserSetting,
    UserRole,
    Token,
    Role,
    RolePermission,
    RoleGroup,
    Permission,
    PermissionGroup,
    GroupPermission,
    RolesHierarchy,
    Business,
    Branch,
    SubscriptionPlan,
    Subscription,
    Payment,
    Card,
    Setting,
    SettingsCategory,
    BusinessSetting,
    BranchSetting,
    SettingAuditLog,
    BranchCustomerDisplay,
    BranchCustomerPromotion,
  } = models;

  // ────────────────────────────────
  //  USER ↔ Security / Auth related
  // ────────────────────────────────
  User.hasOne(UserSecurity, { foreignKey: 'user_uuid', as: 'security' });
  UserSecurity.belongsTo(User, { foreignKey: 'user_uuid', as: 'user' });

  User.hasMany(Token, { foreignKey: 'user_id', as: 'tokens' });
  Token.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

  // ────────────────────────────────
  //  USER ↔ Roles & Permissions
  // ────────────────────────────────
  User.hasMany(UserRole, { foreignKey: 'user_uuid', as: 'userRoles' });
  UserRole.belongsTo(User, { foreignKey: 'user_uuid', as: 'user' });

  Role.hasMany(UserRole, { foreignKey: 'role_uuid', as: 'userAssignments' });
  UserRole.belongsTo(Role, { foreignKey: 'role_uuid', as: 'role' });

  Branch.hasMany(UserRole, { foreignKey: 'branch_uuid', as: 'userAssignments' });
  UserRole.belongsTo(Branch, { foreignKey: 'branch_uuid', as: 'branch' });

  UserRole.belongsTo(User, { foreignKey: 'assigned_by', as: 'assigner' });

  // Role ↔ Permission (many-to-many)
  Role.belongsToMany(Permission, {
    through: RolePermission,
    foreignKey: 'role_uuid',
    as: 'permissions',
  });
  Permission.belongsToMany(Role, {
    through: RolePermission,
    foreignKey: 'permission_uuid',
    as: 'roles',
  });

  // PermissionGroup ↔ Permission (many-to-many)
  PermissionGroup.belongsToMany(Permission, {
    through: GroupPermission,
    foreignKey: 'group_uuid',
    as: 'permissions',
  });
  Permission.belongsToMany(PermissionGroup, {
    through: GroupPermission,
    foreignKey: 'permission_uuid',
    as: 'permissionGroups',
  });

  // Role ↔ PermissionGroup (many-to-many)
  Role.belongsToMany(PermissionGroup, {
    through: RoleGroup,
    foreignKey: 'role_uuid',
    as: 'permissionGroups',
  });
  PermissionGroup.belongsToMany(Role, {
    through: RoleGroup,
    foreignKey: 'group_uuid',
    as: 'roles',
  });

  // Role hierarchy (self-referential)
  Role.hasMany(RolesHierarchy, { foreignKey: 'parent_role_uuid', as: 'childRoles' });
  Role.hasMany(RolesHierarchy, { foreignKey: 'child_role_uuid', as: 'parentRoles' });
  RolesHierarchy.belongsTo(Role, { foreignKey: 'parent_role_uuid', as: 'parentRole' });
  RolesHierarchy.belongsTo(Role, { foreignKey: 'child_role_uuid', as: 'childRole' });

  // ────────────────────────────────
  //  BUSINESS ↔ Branch / Subscription / Payment / Cards
  // ────────────────────────────────
  Business.hasMany(Branch, { foreignKey: 'business_uuid', as: 'branches' });
  Branch.belongsTo(Business, { foreignKey: 'business_uuid', as: 'business' });

  // Tenant scoping: staff users and custom roles belong to a business
  User.belongsTo(Business, { foreignKey: 'business_uuid', as: 'business' });
  Business.hasMany(User, { foreignKey: 'business_uuid', as: 'users' });
  Role.belongsTo(Business, { foreignKey: 'business_uuid', as: 'business' });

  // ────────────────────────────────
  //  BRANCH CUSTOMER DISPLAY
  // ────────────────────────────────
  Branch.hasOne(BranchCustomerDisplay, { foreignKey: 'branch_uuid', as: 'customerDisplay' });
  BranchCustomerDisplay.belongsTo(Branch, { foreignKey: 'branch_uuid', as: 'branch' });
  Branch.hasMany(BranchCustomerPromotion, { foreignKey: 'branch_uuid', as: 'customerPromotions' });
  BranchCustomerPromotion.belongsTo(Branch, { foreignKey: 'branch_uuid', as: 'branch' });

  Business.hasMany(Subscription, { foreignKey: 'business_id', as: 'subscriptions' });
  Subscription.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

  Subscription.hasMany(Payment, { foreignKey: 'subscription_uuid', as: 'payments' });
  Payment.belongsTo(Subscription, { foreignKey: 'subscription_uuid', as: 'subscription' });
  Payment.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

  Business.hasMany(Card, { foreignKey: 'business_id', as: 'cards' });
  Card.belongsTo(Business, { foreignKey: 'business_id', as: 'business' });

  // ────────────────────────────────
  //  SETTINGS (global / business / branch / user)
  // ────────────────────────────────
  SettingsCategory.hasMany(Setting, { foreignKey: 'category_uuid', as: 'settings' });
  Setting.belongsTo(SettingsCategory, { foreignKey: 'category_uuid', as: 'category' });

  // User-specific overrides
  User.hasMany(UserSetting, { foreignKey: 'user_uuid', as: 'userSettings' });
  UserSetting.belongsTo(User, { foreignKey: 'user_uuid', as: 'user' });
  UserSetting.belongsTo(Setting, { foreignKey: 'setting_uuid', as: 'setting' });
  UserSetting.belongsTo(Business, { foreignKey: 'business_uuid', as: 'business' });
  UserSetting.belongsTo(Branch, { foreignKey: 'branch_uuid', as: 'branch' });

  // Business-level settings
  Business.hasMany(BusinessSetting, { foreignKey: 'business_uuid', as: 'businessSettings' });
  BusinessSetting.belongsTo(Business, { foreignKey: 'business_uuid', as: 'business' });
  BusinessSetting.belongsTo(Setting, { foreignKey: 'setting_uuid', as: 'setting' });

  // Branch-level settings
  Branch.hasMany(BranchSetting, { foreignKey: 'branch_uuid', as: 'branchSettings' });
  BranchSetting.belongsTo(Branch, { foreignKey: 'branch_uuid', as: 'branch' });
  BranchSetting.belongsTo(Business, { foreignKey: 'business_uuid', as: 'business' });
  BranchSetting.belongsTo(Setting, { foreignKey: 'setting_uuid', as: 'setting' });

  // Audit log for settings changes
  Setting.hasMany(SettingAuditLog, { foreignKey: 'setting_uuid', as: 'auditLogs' });
  SettingAuditLog.belongsTo(Setting, { foreignKey: 'setting_uuid', as: 'setting' });
  SettingAuditLog.belongsTo(User, { foreignKey: 'changed_by', as: 'changer' });

  // ────────────────────────────────
  //  SUBSCRIPTION PLANS
  // ────────────────────────────────
  SubscriptionPlan.hasMany(Subscription, {
    foreignKey: 'subscription_plan_uuid',
    as: 'subscriptions',
  });
  Subscription.belongsTo(SubscriptionPlan, { foreignKey: 'subscription_plan_uuid', as: 'plan' });

  // ────────────────────────────────
  //  COMMON AUDIT HOOKS & ASSOCIATIONS
  // ────────────────────────────────
  const auditModels = [
    UserSecurity,
    Token,
    Role,
    Permission,
    RolePermission,
    RoleGroup,
    PermissionGroup,
    GroupPermission,
    Business,
    Branch,
    Subscription,
    Payment,
    Card,
    Setting,
    SettingsCategory,
    SubscriptionPlan,
    BranchCustomerDisplay,
    BranchCustomerPromotion,
  ];

  auditModels.forEach((Model) => {
    if (!Model) return;

    // 1. Establish Query Associations (Allows `include: 'creator'`)
    if (Model.getAttributes().created_by)
      Model.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
    if (Model.getAttributes().updated_by)
      Model.belongsTo(User, { foreignKey: 'updated_by', as: 'updater' });
    if (Model.getAttributes().deleted_by)
      Model.belongsTo(User, { foreignKey: 'deleted_by', as: 'deleter' });

    // 2. Add Automation Hooks (Auto-fills values from req.user)
    Model.addHook('beforeCreate', (instance, options) => {
      if (options.userId && !instance.created_by) {
        instance.created_by = options.userId;
      }
    });

    Model.addHook('beforeUpdate', (instance, options) => {
      if (options.userId) {
        instance.updated_by = options.userId;
      }
    });

    Model.addHook('beforeDestroy', (instance, options) => {
      // In paranoid mode, Sequelize automatically handles the UPDATE query for deletedAt.
      // All we need to do is inject the deleted_by value before the query executes.
      if (options.userId) {
        instance.deleted_by = options.userId;
      }
    });
  });
};

module.exports = setupAssociations;
