'use strict';

const { Business, Branch } = require('../../../models');
const { Op } = require('sequelize');
const ApiError = require('../../../utils/ApiError');
const ScopeService = require('../../rbac/services/scope.service');

class BusinessService {
  /**
   * Create a new business.
   * @param {object} actorContext - RBAC context (from req.rbac)
   * @param {object} dto - Validated request body
   */
  static async create(actorContext, dto) {
    const {
      name,
      legal_name,
      registration_number,
      tax_id,
      industry_type,
      default_currency,
      financial_year_start,
      logo_url,
      website,
      phone,
      email,
      address_line_1,
      address_line_2,
      city,
      state,
      country,
      postal_code,
    } = dto;

    const business = await Business.create(
      {
        name,
        legal_name,
        registration_number,
        tax_id,
        industry_type,
        default_currency,
        financial_year_start,
        logo_url,
        website,
        phone,
        email,
        address_line_1,
        address_line_2,
        city,
        state,
        country,
        postal_code,
        created_by: actorContext.userUuid,
      },
      { userId: actorContext.userUuid },
    );

    return business;
  }

  /**
   * List businesses with pagination and filters.
   * Non-system roles can only see businesses they are linked to (future scope).
   */
  static async list(actorContext, filters = {}) {
    const {
      page = 1,
      limit = 10,
      search,
      name,
      industry_type,
      country,
      sort = 'created_at',
      order = 'DESC',
    } = filters;

    const safePage = Math.max(1, parseInt(page));
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit)));
    const offset = (safePage - 1) * safeLimit;

    const where = {};
    // Business users only ever see the business they belong to
    if (!ScopeService.isPlatform(actorContext)) where.uuid = actorContext.businessUuid || null;

    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { legal_name: { [Op.iLike]: `%${search}%` } },
      ];
    }
    if (name) where.name = { [Op.iLike]: `%${name}%` };
    if (industry_type) where.industry_type = { [Op.iLike]: `%${industry_type}%` };
    if (country) where.country = { [Op.iLike]: `%${country}%` };

    const validSortFields = ['created_at', 'name', 'country', 'industry_type'];
    const sortField = validSortFields.includes(sort) ? sort : 'created_at';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const { count, rows } = await Business.findAndCountAll({
      where,
      order: [[sortField, sortOrder]],
      limit: safeLimit,
      offset,
    });

    return {
      businesses: rows,
      pagination: {
        total: count,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(count / safeLimit),
      },
    };
  }

  /**
   * Get a single business by UUID.
   */
  static async getOne(uuid, actorContext = null) {
    if (actorContext && !ScopeService.isPlatform(actorContext) && uuid !== actorContext.businessUuid) {
      throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');
    }
    const business = await Business.findOne({
      where: { uuid },
      include: [{ association: 'branches', required: false }],
    });
    if (!business) throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');
    return business;
  }

  /**
   * Update a business.
   */
  static async update(actorContext, uuid, dto) {
    ScopeService.assertBusinessInScope(actorContext, uuid);
    const business = await Business.findByPk(uuid);
    if (!business) throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');

    const allowedFields = [
      'name',
      'legal_name',
      'registration_number',
      'tax_id',
      'industry_type',
      'default_currency',
      'financial_year_start',
      'logo_url',
      'website',
      'phone',
      'email',
      'address_line_1',
      'address_line_2',
      'city',
      'state',
      'country',
      'postal_code',
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (dto[field] !== undefined) updates[field] = dto[field];
    }

    await business.update(updates, { userId: actorContext.userUuid });
    return business.reload();
  }

  /**
   * Soft-delete a business (paranoid).
   * Also soft-deletes all its branches.
   */
  static async remove(actorContext, uuid) {
    const business = await Business.findByPk(uuid);
    if (!business) throw ApiError.notFound('Business not found', 'BUSINESS_NOT_FOUND');

    // Soft-delete all branches under this business
    await Branch.update({ deleted_by: actorContext.userUuid }, { where: { business_uuid: uuid } });
    await Branch.destroy({ where: { business_uuid: uuid } });

    await business.update({ deleted_by: actorContext.userUuid }, { userId: actorContext.userUuid });
    await business.destroy({ userId: actorContext.userUuid });

    return { message: 'Business deleted successfully', uuid };
  }
}

module.exports = BusinessService;
