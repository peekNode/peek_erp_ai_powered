'use strict';

const { Branch, Business } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const ScopeService = require('../../rbac/services/scope.service');
const SubscriptionAccess = require('../../subscription/services/subscriptionAccess.service');

class BranchService {
  /**
   * Create a branch under a validated business.
   */
  static async create(actorContext, dto) {
    const {
      business_uuid,
      name,
      branch_type,
      is_head_office,
      phone,
      email,
      timezone,
      latitude,
      longitude,
      address_line_1,
      address_line_2,
      city,
      state,
      country,
      postal_code,
      status,
    } = dto;

    ScopeService.assertBusinessInScope(actorContext, business_uuid);

    // Ensure business exists
    const business = await Business.findByPk(business_uuid);
    if (!business) throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');

    // Enforce single head office per business
    if (is_head_office) {
      const existingHead = await Branch.findOne({
        where: { business_uuid, is_head_office: true },
      });
      if (existingHead) {
        throw ApiError.conflict(
          'A head office branch already exists for this business',
          'DUPLICATE_HEAD_OFFICE',
        );
      }
    }

    if ((status || 'active') === 'active') await SubscriptionAccess.assertRoomForBranch(business_uuid);

    const branch = await Branch.create(
      {
        business_uuid,
        name,
        branch_type,
        is_head_office: !!is_head_office,
        phone,
        email,
        timezone,
        latitude,
        longitude,
        address_line_1,
        address_line_2,
        city,
        state,
        country,
        postal_code,
        status: status || 'active',
        created_by: actorContext.userUuid,
      },
      { userId: actorContext.userUuid },
    );

    return branch;
  }

  /**
   * List branches with filtering and pagination.
   */
  static async list(filters = {}, actorContext = null) {
    const {
      page = 1,
      limit = 10,
      business_uuid,
      status,
      city,
      sort = 'created_at',
      order = 'DESC',
    } = filters;

    const safePage = Math.max(1, parseInt(page));
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit)));
    const offset = (safePage - 1) * safeLimit;

    const where = {};
    if (business_uuid) where.business_uuid = business_uuid;
    // Business users: own business only; branch-limited users: their branches only
    if (actorContext && !ScopeService.isPlatform(actorContext)) {
      where.business_uuid = actorContext.businessUuid || null;
      if (!actorContext.businessWide) where.uuid = { [Op.in]: actorContext.branchUuids };
    }
    if (status) where.status = status;
    if (city) where.city = { [Op.iLike]: `%${city}%` };

    const validSortFields = ['created_at', 'name', 'city', 'status'];
    const sortField = validSortFields.includes(sort) ? sort : 'created_at';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const { count, rows } = await Branch.findAndCountAll({
      where,
      include: [{ association: 'business', attributes: ['uuid', 'name', 'business_code'] }],
      order: [[sortField, sortOrder]],
      limit: safeLimit,
      offset,
    });

    return {
      branches: rows,
      pagination: {
        total: count,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(count / safeLimit),
      },
    };
  }

  /**
   * Get a single branch by UUID.
   */
  static async getOne(uuid, actorContext = null) {
    if (actorContext) await ScopeService.assertBranchInScope(actorContext, uuid);
    const branch = await Branch.findOne({
      where: { uuid },
      include: [{ association: 'business', attributes: ['uuid', 'name', 'business_code'] }],
    });
    if (!branch) throw ApiError.notFound('Branch not found', 'BRANCH_NOT_FOUND');
    return branch;
  }

  /**
   * Update a branch.
   */
  static async update(actorContext, uuid, dto) {
    await ScopeService.assertBranchInScope(actorContext, uuid);
    const branch = await Branch.findByPk(uuid);
    if (!branch) throw ApiError.notFound('Branch not found', 'BRANCH_NOT_FOUND');

    // Protect against duplicate head office when elevating
    if (dto.is_head_office === true && !branch.is_head_office) {
      const existingHead = await Branch.findOne({
        where: { business_uuid: branch.business_uuid, is_head_office: true },
      });
      if (existingHead && existingHead.uuid !== uuid) {
        throw ApiError.conflict(
          'A head office branch already exists for this business',
          'DUPLICATE_HEAD_OFFICE',
        );
      }
    }

    const allowedFields = [
      'name',
      'branch_type',
      'is_head_office',
      'phone',
      'email',
      'timezone',
      'latitude',
      'longitude',
      'address_line_1',
      'address_line_2',
      'city',
      'state',
      'country',
      'postal_code',
      'status',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (dto[field] !== undefined) updates[field] = dto[field];
    }

    if (updates.status === 'active' && branch.status !== 'active') {
      await SubscriptionAccess.assertRoomForBranch(branch.business_uuid);
    }

    await branch.update(updates, { userId: actorContext.userUuid });
    return branch.reload();
  }

  /**
   * Soft-delete a branch.
   */
  static async remove(actorContext, uuid) {
    await ScopeService.assertBranchInScope(actorContext, uuid);
    const branch = await Branch.findByPk(uuid);
    if (!branch) throw ApiError.notFound('Branch not found', 'BRANCH_NOT_FOUND');

    await branch.update({ deleted_by: actorContext.userUuid }, { userId: actorContext.userUuid });
    await branch.destroy({ userId: actorContext.userUuid });

    return { message: 'Branch deleted successfully', uuid };
  }
}

module.exports = BranchService;
