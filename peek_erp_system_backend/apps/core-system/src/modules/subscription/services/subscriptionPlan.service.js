'use strict';

const { SubscriptionPlan, Subscription } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const { PLAN_TYPE, BILLING_CYCLE, PLAN_CURRENCY } = require('../constants/subscription.constants');

class SubscriptionPlanService {
  /**
   * Create a new subscription plan.
   * Prevents duplicate name + version combos.
   *
   * @param {object} actorContext - { userUuid }
   * @param {object} dto
   */
  static async createPlan(actorContext, dto) {
    const {
      name,
      description,
      plan_type,
      billing_cycle,
      price,
      trial_days,
      grace_period_days,
      max_users,
      max_branches,
      max_storage_mb,
      feature_config,
      is_active,
      is_public,
      version,
    } = dto;

    const resolvedVersion = parseInt(version || 1, 10);

    // Monthly and yearly versions of a plan share the name
    const existing = await SubscriptionPlan.findOne({
      where: { name, billing_cycle, version: resolvedVersion },
    });
    if (existing) {
      throw ApiError.conflict(
        `A ${billing_cycle} plan with name "${name}" and version ${resolvedVersion} already exists`,
        'DUPLICATE_PLAN',
      );
    }

    return await SubscriptionPlan.create(
      {
        name,
        description,
        plan_type,
        billing_cycle,
        price: price ?? null,
        trial_days: trial_days ?? 0,
        grace_period_days: grace_period_days ?? 0,
        max_users: max_users ?? null,
        max_branches: max_branches ?? null,
        max_storage_mb: max_storage_mb ?? null,
        feature_config: feature_config ?? null,
        is_active: is_active !== undefined ? is_active : true,
        is_public: is_public !== undefined ? is_public : true,
        version: resolvedVersion,
        created_by: actorContext.userUuid,
      },
      { userId: actorContext.userUuid },
    );
  }

  /**
   * Update a subscription plan.
   * Blocks modifying soft-deleted plans; prevents is_active flag abuse.
   *
   * @param {object} actorContext - { userUuid }
   * @param {string} uuid
   * @param {object} dto
   */
  static async updatePlan(actorContext, uuid, dto) {
    const plan = await this.getPlanByUuid(uuid);

    // If plan is being deactivated, that's fine. But if someone tries to update
    // a plan that was explicitly deleted (paranoid), that's caught by getPlanByUuid.
    // Guard: if plan is already inactive and caller is NOT toggling is_active, warn.
    if (
      !plan.is_active &&
      Object.keys(dto).length > 0 &&
      dto.is_active === undefined &&
      dto.is_active !== true
    ) {
      throw ApiError.badRequest(
        'Cannot modify an inactive plan. Re-activate it first by setting is_active to true.',
        'PLAN_INACTIVE',
      );
    }

    // Prevent version change that would create a duplicate
    if (dto.version !== undefined || dto.name !== undefined || dto.billing_cycle !== undefined) {
      const newName = dto.name || plan.name;
      const newVersion = parseInt(dto.version || plan.version, 10);

      const collision = await SubscriptionPlan.findOne({
        where: {
          name: newName,
          billing_cycle: dto.billing_cycle || plan.billing_cycle,
          version: newVersion,
          uuid: { [Op.ne]: uuid },
        },
      });
      if (collision) {
        throw ApiError.conflict(
          `A plan with name "${newName}" and version ${newVersion} already exists`,
          'DUPLICATE_PLAN',
        );
      }
    }

    const allowedFields = [
      'name',
      'description',
      'plan_type',
      'billing_cycle',
      'price',
      'trial_days',
      'grace_period_days',
      'max_users',
      'max_branches',
      'max_storage_mb',
      'feature_config',
      'is_active',
      'is_public',
      'version',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (dto[field] !== undefined) updates[field] = dto[field];
    }

    await plan.update(updates, { userId: actorContext.userUuid });
    return plan.reload();
  }

  /**
   * Soft-delete a subscription plan.
   *
   * @param {object} actorContext - { userUuid }
   * @param {string} uuid
   */
  static async deletePlan(actorContext, uuid) {
    const plan = await this.getPlanByUuid(uuid);
    if (await Subscription.count({ where: { subscription_plan_uuid: uuid } })) {
      throw ApiError.conflict('Businesses have this plan. Set it to inactive instead, then nobody new can choose it.', 'PLAN_IN_USE');
    }

    // Set deleted_by before paranoid destroy
    await plan.update({ deleted_by: actorContext.userUuid }, { userId: actorContext.userUuid });
    await plan.destroy({ userId: actorContext.userUuid });

    return { message: 'Subscription plan deleted successfully', uuid };
  }

  /**
   * List subscription plans with optional filters.
   *
   * @param {object} filters - { is_active, is_public, plan_type, page, limit }
   */
  static async listPlans(filters = {}) {
    const {
      is_active,
      is_public,
      plan_type,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC',
    } = filters;

    const safePage = Math.max(1, parseInt(page, 10));
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (safePage - 1) * safeLimit;

    const where = {};
    if (is_active !== undefined) where.is_active = is_active === 'true' || is_active === true;
    if (is_public !== undefined) where.is_public = is_public === 'true' || is_public === true;
    if (plan_type && Object.values(PLAN_TYPE).includes(plan_type)) {
      where.plan_type = plan_type;
    }

    const validSortFields = ['created_at', 'name', 'price', 'plan_type', 'version'];
    const sortField = validSortFields.includes(sort) ? sort : 'created_at';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const { count, rows } = await SubscriptionPlan.findAndCountAll({
      where,
      order: [[sortField, sortOrder]],
      limit: safeLimit,
      offset,
    });

    return {
      plans: rows,
      pagination: {
        total: count,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(count / safeLimit),
      },
    };
  }

  /**
   * Get a single subscription plan by UUID.
   *
   * @param {string} uuid
   */
  static async getPlanByUuid(uuid) {
    const plan = await SubscriptionPlan.findByPk(uuid);
    if (!plan) {
      throw ApiError.notFound('Subscription plan not found', 'PLAN_NOT_FOUND');
    }
    return plan;
  }

  /** What the website shows: only plans on offer, and only what a visitor may know. */
  static async listOffered() {
    const plans = await SubscriptionPlan.findAll({
      where: { is_active: true, is_public: true },
      attributes: ['uuid', 'name', 'billing_cycle', 'price', 'max_users', 'max_branches', 'feature_config', 'is_active', 'is_public'],
      order: [['price', 'ASC']],
    });
    return plans.map((plan) => ({ ...plan.toJSON(), currency_code: PLAN_CURRENCY }));
  }
}

module.exports = SubscriptionPlanService;
