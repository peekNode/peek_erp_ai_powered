'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const CardService = require('../services/card.service');
const CardValidator = require('../validators/card.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class CardController {
  /**
   * @swagger
   * /cs/api/v1/cards:
   *   post:
   *     summary: Add a new payment card (stores provider token only — no raw card data)
   *     tags: [Cards]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id, card_holder_name, last_four_digits, brand, expiry_month, expiry_year, provider_token, payment_provider]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *               card_holder_name:
   *                 type: string
   *                 example: John Doe
   *               last_four_digits:
   *                 type: string
   *                 example: "4242"
   *               brand:
   *                 type: string
   *                 enum: [visa, mastercard, amex, other]
   *               expiry_month:
   *                 type: integer
   *                 example: 12
   *               expiry_year:
   *                 type: integer
   *                 example: 2028
   *               provider_token:
   *                 type: string
   *                 description: Opaque token from the payment provider (e.g. Stripe card token)
   *               payment_provider:
   *                 type: string
   *                 enum: [stripe, paypal, internal, other]
   *               billing_address_line1:
   *                 type: string
   *               billing_city:
   *                 type: string
   *               billing_country:
   *                 type: string
   *                 example: US
   *     responses:
   *       201:
   *         description: Card added successfully
   *       409:
   *         description: Duplicate card token
   */
  static async add(req, res, next) {
    try {
      CardValidator.validateAdd(req.body);
      const actor = buildActorContext(req);
      const card = await CardService.addCard(actor, req.body);
      return res.status(201).json(ApiResponse.success(card, 'Card added successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/cards:
   *   get:
   *     summary: List all cards for a business
   *     tags: [Cards]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: query, name: business_id, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       200:
   *         description: List of cards (provider_token excluded for security)
   */
  static async list(req, res, next) {
    try {
      const { business_id } = req.query;
      CardValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const cards = await CardService.listCards(business_id, actor);
      return res.json(ApiResponse.success(cards, 'Cards retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/cards/{uuid}/default:
   *   patch:
   *     summary: Set a card as the default payment method
   *     tags: [Cards]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *     responses:
   *       200:
   *         description: Default card set successfully
   *       400:
   *         description: Card is inactive
   */
  static async setDefault(req, res, next) {
    try {
      CardValidator.validateUuid(req.params.uuid, 'card uuid');
      const { business_id } = req.body;
      CardValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const card = await CardService.setDefaultCard(actor, req.params.uuid, business_id);
      return res.json(ApiResponse.success(card, 'Default card set successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/cards/{uuid}:
   *   delete:
   *     summary: Soft-delete a card
   *     tags: [Cards]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *     responses:
   *       200:
   *         description: Card deleted
   *       400:
   *         description: Cannot delete default card
   */
  static async remove(req, res, next) {
    try {
      CardValidator.validateUuid(req.params.uuid, 'card uuid');
      const { business_id } = req.body;
      CardValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const result = await CardService.deleteCard(actor, req.params.uuid, business_id);
      return res.json(ApiResponse.success(result, 'Card deleted successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/cards/{uuid}/toggle-active:
   *   patch:
   *     summary: Activate or deactivate a card
   *     tags: [Cards]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id, is_active]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *               is_active:
   *                 type: boolean
   *     responses:
   *       200:
   *         description: Card status updated
   */
  static async toggleActive(req, res, next) {
    try {
      CardValidator.validateUuid(req.params.uuid, 'card uuid');
      const { business_id, is_active } = req.body;
      CardValidator.validateUuid(business_id, 'business_id');

      if (is_active === undefined || is_active === null) {
        const ApiError = require('../../../utils/ApiError');
        throw ApiError.badRequest("'is_active' is required", 'VALIDATION_ERROR');
      }

      const actor = buildActorContext(req);
      const card = await CardService.toggleCardActive(
        actor,
        req.params.uuid,
        business_id,
        Boolean(is_active),
      );
      const msg = is_active ? 'Card activated successfully' : 'Card deactivated successfully';
      return res.json(ApiResponse.success(card, msg));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = CardController;
