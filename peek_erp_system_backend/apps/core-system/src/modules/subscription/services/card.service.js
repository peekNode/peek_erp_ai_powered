'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// Card Service
// Manages payment cards per business. Enforces no raw card data.
// Default card switching uses a DB transaction to prevent race conditions.
// ─────────────────────────────────────────────────────────────────────────────

const { Card, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const ScopeService = require('../../rbac/services/scope.service');

class CardService {
  // ─────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────

  static _assertOwnership(card, businessId, actorContext) {
    ScopeService.assertBusinessInScope(actorContext, card.business_id);
    if (card.business_id !== businessId) {
      throw ApiError.forbidden(
        'Access denied: card belongs to a different business',
        'CROSS_BUSINESS_ACCESS',
      );
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Add Card
  // ─────────────────────────────────────────────────────────────

  /**
   * Add a new card for a business.
   * Only stores the provider_token — never raw card data.
   *
   * @param {object} actorContext
   * @param {object} dto
   */
  static async addCard(actorContext, dto) {
    const {
      business_id,
      card_holder_name,
      last_four_digits,
      brand,
      expiry_month,
      expiry_year,
      provider_token,
      payment_provider,
      billing_address_line1,
      billing_address_line2,
      billing_city,
      billing_state,
      billing_postal_code,
      billing_country,
    } = dto;

    ScopeService.assertBusinessInScope(actorContext, business_id);

    // Prevent duplicate token for the same business (unique index in model)
    const existing = await Card.findOne({ where: { business_id, provider_token } });
    if (existing) {
      throw ApiError.conflict(
        'This card has already been added to this business',
        'DUPLICATE_CARD',
      );
    }

    const isFirstCard = (await Card.count({ where: { business_id } })) === 0;

    return await Card.create(
      {
        business_id,
        card_holder_name,
        last_four_digits: String(last_four_digits),
        brand,
        expiry_month: parseInt(expiry_month, 10),
        expiry_year: parseInt(expiry_year, 10),
        provider_token, // Only the opaque token — NEVER raw card number
        payment_provider,
        is_default: isFirstCard, // Auto-set default if first card
        is_active: true,
        billing_address_line1: billing_address_line1 || null,
        billing_address_line2: billing_address_line2 || null,
        billing_city: billing_city || null,
        billing_state: billing_state || null,
        billing_postal_code: billing_postal_code || null,
        billing_country: billing_country || null,
        created_by: actorContext.userUuid,
      },
      { userId: actorContext.userUuid },
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Set Default Card
  // ─────────────────────────────────────────────────────────────

  /**
   * Set a card as the default payment method for a business.
   * Uses a DB transaction to atomically clear all existing defaults
   * and set the new one — prevents race conditions.
   *
   * @param {object} actorContext
   * @param {string} uuid         - Card UUID to set as default
   * @param {string} businessId
   */
  static async setDefaultCard(actorContext, uuid, businessId) {
    const card = await Card.findByPk(uuid);
    if (!card) throw ApiError.notFound('Card not found', 'CARD_NOT_FOUND');

    this._assertOwnership(card, businessId, actorContext);

    if (!card.is_active) {
      throw ApiError.badRequest('Cannot set an inactive card as default', 'CARD_INACTIVE');
    }

    if (card.is_default) {
      return card; // Already the default — idempotent
    }

    // Atomic swap inside a transaction
    const t = await sequelize.transaction();
    try {
      // Clear all defaults for this business
      await Card.update(
        { is_default: false },
        { where: { business_id: businessId, is_default: true }, transaction: t },
      );

      // Set the new default
      await card.update({ is_default: true }, { userId: actorContext.userUuid, transaction: t });

      await t.commit();
      return card.reload();
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  // ─────────────────────────────────────────────────────────────
  // List Cards
  // ─────────────────────────────────────────────────────────────

  /**
   * List all non-deleted cards for a business.
   * Default card appears first.
   *
   * @param {string} businessId
   * @param {object} actorContext
   */
  static async listCards(businessId, actorContext) {
    ScopeService.assertBusinessInScope(actorContext, businessId);
    return await Card.findAll({
      where: { business_id: businessId },
      order: [
        ['is_default', 'DESC'],
        ['created_at', 'DESC'],
      ],
      // Exclude the raw provider_token from list response for security
      attributes: { exclude: ['provider_token'] },
    });
  }

  // ─────────────────────────────────────────────────────────────
  // Soft Delete Card
  // ─────────────────────────────────────────────────────────────

  /**
   * @param {object} actorContext
   * @param {string} uuid
   * @param {string} businessId
   */
  static async deleteCard(actorContext, uuid, businessId) {
    const card = await Card.findByPk(uuid);
    if (!card) throw ApiError.notFound('Card not found', 'CARD_NOT_FOUND');

    this._assertOwnership(card, businessId, actorContext);

    if (card.is_default) {
      throw ApiError.badRequest(
        'Cannot delete the default card. Set another card as default first.',
        'DEFAULT_CARD_DELETION',
      );
    }

    await card.update({ deleted_by: actorContext.userUuid }, { userId: actorContext.userUuid });
    await card.destroy({ userId: actorContext.userUuid });

    return { message: 'Card deleted successfully', uuid };
  }

  // ─────────────────────────────────────────────────────────────
  // Toggle Active
  // ─────────────────────────────────────────────────────────────

  /**
   * Activate or deactivate a card.
   *
   * @param {object} actorContext
   * @param {string} uuid
   * @param {string} businessId
   * @param {boolean} isActive
   */
  static async toggleCardActive(actorContext, uuid, businessId, isActive) {
    const card = await Card.findByPk(uuid);
    if (!card) throw ApiError.notFound('Card not found', 'CARD_NOT_FOUND');

    this._assertOwnership(card, businessId, actorContext);

    // Cannot deactivate the default card
    if (!isActive && card.is_default) {
      throw ApiError.badRequest(
        'Cannot deactivate the default card. Set another card as default first.',
        'DEFAULT_CARD_DEACTIVATION',
      );
    }

    await card.update({ is_active: isActive }, { userId: actorContext.userUuid });
    return card.reload();
  }
}

module.exports = CardService;
