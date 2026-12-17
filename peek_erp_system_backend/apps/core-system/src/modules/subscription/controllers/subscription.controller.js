'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const SubscriptionService = require('../services/subscription.service');
const SubscriptionValidator = require('../validators/subscription.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class SubscriptionController {
  /**
   * @swagger
   * /cs/api/v1/subscriptions:
   *   post:
   *     summary: Create a new subscription for a business
   *     tags: [Subscriptions]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id, subscription_plan_uuid, start_date, currency_code]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *               subscription_plan_uuid:
   *                 type: string
   *                 format: uuid
   *               start_date:
   *                 type: string
   *                 format: date
   *                 example: "2026-04-01"
   *               currency_code:
   *                 type: string
   *                 example: USD
   *               price_at_subscription:
   *                 type: number
   *               discount_percentage:
   *                 type: number
   *                 example: 0
   *               tax_percentage:
   *                 type: number
   *                 example: 0
   *               auto_renew:
   *                 type: boolean
   *                 default: true
   *     responses:
   *       201:
   *         description: Subscription created successfully
   *       400:
   *         $ref: '#/components/responses/ValidationError'
   *       409:
   *         description: Duplicate active subscription
   */
  static async create(req, res, next) {
    try {
      SubscriptionValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      const subscription = await SubscriptionService.createSubscription(actor, req.body);
      return res
        .status(201)
        .json(ApiResponse.success(subscription, 'Subscription created successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscriptions/{uuid}/upgrade:
   *   patch:
   *     summary: Upgrade or downgrade a subscription to a different plan
   *     tags: [Subscriptions]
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
   *             required: [subscription_plan_uuid, business_id]
   *             properties:
   *               subscription_plan_uuid:
   *                 type: string
   *                 format: uuid
   *               business_id:
   *                 type: string
   *                 format: uuid
   *               proration_note:
   *                 type: string
   *     responses:
   *       200:
   *         description: Subscription plan changed
   *       400:
   *         description: Invalid plan or subscription state
   */
  static async change(req, res, next) {
    try {
      SubscriptionValidator.validateUuid(req.params.uuid, 'subscription uuid');
      SubscriptionValidator.validateChange(req.body);
      const actor = buildActorContext(req);
      const subscription = await SubscriptionService.changeSubscription(
        actor,
        req.params.uuid,
        req.body,
      );
      return res.json(ApiResponse.success(subscription, 'Subscription changed successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscriptions/{uuid}/cancel:
   *   patch:
   *     summary: Cancel a subscription
   *     tags: [Subscriptions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     requestBody:
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *               cancellation_reason:
   *                 type: string
   *     responses:
   *       200:
   *         description: Subscription cancelled
   */
  static async cancel(req, res, next) {
    try {
      SubscriptionValidator.validateUuid(req.params.uuid, 'subscription uuid');
      SubscriptionValidator.validateCancel(req.body);
      const actor = buildActorContext(req);
      const subscription = await SubscriptionService.cancelSubscription(
        actor,
        req.params.uuid,
        req.body,
      );
      return res.json(ApiResponse.success(subscription, 'Subscription cancelled successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscriptions/{uuid}/resume:
   *   patch:
   *     summary: Resume a past_due or suspended subscription (only within grace period)
   *     tags: [Subscriptions]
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
   *         description: Subscription resumed
   *       400:
   *         description: Grace period expired or subscription not resumable
   */
  static async resume(req, res, next) {
    try {
      SubscriptionValidator.validateUuid(req.params.uuid, 'subscription uuid');
      const actor = buildActorContext(req);
      const subscription = await SubscriptionService.resumeSubscription(
        actor,
        req.params.uuid,
      );
      return res.json(ApiResponse.success(subscription, 'Subscription resumed successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscriptions:
   *   get:
   *     summary: Get all subscriptions for a business
   *     tags: [Subscriptions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: query, name: business_id, required: true, schema: { type: string, format: uuid } }
   *       - { in: query, name: status, schema: { type: string, enum: [trialing, active, past_due, cancelled, expired, suspended] } }
   *       - { in: query, name: page, schema: { type: integer, default: 1 } }
   *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
   *     responses:
   *       200:
   *         description: List of subscriptions
   */
  static async listByBusiness(req, res, next) {
    try {
      const { business_id } = req.query;
      SubscriptionValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const result = await SubscriptionService.getSubscriptionsByBusiness(
        business_id,
        actor,
        req.query,
      );
      return res.json(ApiResponse.success(result, 'Subscriptions retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscriptions/active:
   *   get:
   *     summary: Get the active subscription for a business
   *     tags: [Subscriptions]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: query, name: business_id, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       200:
   *         description: Active subscription
   *       404:
   *         description: No active subscription found
   */
  static async getActive(req, res, next) {
    try {
      const { business_id } = req.query;
      SubscriptionValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const subscription = await SubscriptionService.getActiveSubscription(business_id, actor);
      return res.json(
        ApiResponse.success(subscription, 'Active subscription retrieved successfully'),
      );
    } catch (err) {
      next(err);
    }
  }

  static async renew(req, res, next) {
    try {
      SubscriptionValidator.validateUuid(req.params.uuid, 'subscription uuid');
      const dto = SubscriptionValidator.validateRenew(req.body);
      const subscription = await SubscriptionService.renewSubscription(buildActorContext(req), req.params.uuid, dto);
      return res.json(ApiResponse.success(subscription, 'Subscription renewed successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getSummary(req, res, next) {
    try {
      const { business_id } = req.query;
      SubscriptionValidator.validateUuid(business_id, 'business_id');
      const summary = await SubscriptionService.getSummary(business_id, buildActorContext(req));
      return res.json(ApiResponse.success(summary, 'Subscription summary retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getOverview(req, res, next) {
    try {
      const rows = await SubscriptionService.listOverview();
      return res.json(ApiResponse.success(rows, 'Subscriptions of all businesses retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = SubscriptionController;
