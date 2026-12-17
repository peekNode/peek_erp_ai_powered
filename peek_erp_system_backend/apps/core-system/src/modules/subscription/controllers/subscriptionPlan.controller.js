'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const SubscriptionPlanService = require('../services/subscriptionPlan.service');
const SubscriptionPlanValidator = require('../validators/subscriptionPlan.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class SubscriptionPlanController {
  /**
   * @swagger
   * /cs/api/v1/subscription-plans:
   *   post:
   *     summary: Create a new subscription plan
   *     tags: [Subscription Plans]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [name, plan_type, billing_cycle]
   *             properties:
   *               name:
   *                 type: string
   *                 example: Professional
   *               description:
   *                 type: string
   *               plan_type:
   *                 type: string
   *                 enum: [free, trial, paid, enterprise]
   *               billing_cycle:
   *                 type: string
   *                 enum: [monthly, yearly, custom]
   *               price:
   *                 type: number
   *                 example: 49.00
   *               trial_days:
   *                 type: integer
   *                 example: 14
   *               grace_period_days:
   *                 type: integer
   *                 example: 7
   *               max_users:
   *                 type: integer
   *               max_branches:
   *                 type: integer
   *               max_storage_mb:
   *                 type: integer
   *               feature_config:
   *                 type: object
   *               is_active:
   *                 type: boolean
   *               is_public:
   *                 type: boolean
   *               version:
   *                 type: integer
   *                 example: 1
   *     responses:
   *       201:
   *         description: Subscription plan created successfully
   *       400:
   *         description: Validation error
   *       409:
   *         description: Duplicate plan version
   */
  static async create(req, res, next) {
    try {
      SubscriptionPlanValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      const plan = await SubscriptionPlanService.createPlan(actor, req.body);
      return res
        .status(201)
        .json(ApiResponse.success(plan, 'Subscription plan created successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscription-plans:
   *   get:
   *     summary: List subscription plans
   *     tags: [Subscription Plans]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: query, name: is_active, schema: { type: boolean } }
   *       - { in: query, name: is_public, schema: { type: boolean } }
   *       - { in: query, name: plan_type, schema: { type: string, enum: [free, trial, paid, enterprise] } }
   *       - { in: query, name: page, schema: { type: integer, default: 1 } }
   *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
   *       - { in: query, name: sort, schema: { type: string, default: created_at } }
   *       - { in: query, name: order, schema: { type: string, enum: [ASC, DESC], default: DESC } }
   *     responses:
   *       200:
   *         description: List of subscription plans
   */
  static async list(req, res, next) {
    try {
      const result = await SubscriptionPlanService.listPlans(req.query);
      return res.json(ApiResponse.success(result, 'Subscription plans retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscription-plans/{uuid}:
   *   get:
   *     summary: Get a single subscription plan by UUID
   *     tags: [Subscription Plans]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       200:
   *         description: Subscription plan details
   *       404:
   *         description: Plan not found
   */
  static async getOne(req, res, next) {
    try {
      SubscriptionPlanValidator.validateUuid(req.params.uuid, 'plan uuid');
      const plan = await SubscriptionPlanService.getPlanByUuid(req.params.uuid);
      return res.json(ApiResponse.success(plan, 'Subscription plan retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscription-plans/{uuid}:
   *   patch:
   *     summary: Update a subscription plan
   *     tags: [Subscription Plans]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     requestBody:
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               name: { type: string }
   *               description: { type: string }
   *               price: { type: number }
   *               is_active: { type: boolean }
   *               is_public: { type: boolean }
   *     responses:
   *       200:
   *         description: Subscription plan updated
   *       404:
   *         description: Plan not found
   */
  static async update(req, res, next) {
    try {
      SubscriptionPlanValidator.validateUuid(req.params.uuid, 'plan uuid');
      SubscriptionPlanValidator.validateUpdate(req.body);
      const actor = buildActorContext(req);
      const plan = await SubscriptionPlanService.updatePlan(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(plan, 'Subscription plan updated successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/subscription-plans/{uuid}:
   *   delete:
   *     summary: Soft-delete a subscription plan
   *     tags: [Subscription Plans]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       200:
   *         description: Subscription plan deleted
   *       404:
   *         description: Plan not found
   */
  static async remove(req, res, next) {
    try {
      SubscriptionPlanValidator.validateUuid(req.params.uuid, 'plan uuid');
      const actor = buildActorContext(req);
      const result = await SubscriptionPlanService.deletePlan(actor, req.params.uuid);
      return res.json(ApiResponse.success(result, 'Subscription plan deleted successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async listPublic(req, res, next) {
    try {
      const plans = await SubscriptionPlanService.listOffered();
      return res.json(ApiResponse.success(plans, 'Plans on offer retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = SubscriptionPlanController;
