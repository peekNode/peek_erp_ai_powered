'use strict';

const ApiResponse = require('../../../utils/ApiResponse');
const PaymentService = require('../services/payment.service');
const PaymentValidator = require('../validators/payment.validator');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');

class PaymentController {
  /**
   * @swagger
   * /cs/api/v1/payments:
   *   post:
   *     summary: Create a payment for a subscription
   *     tags: [Payments]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [business_id, subscription_uuid, amount, payment_method, payment_provider, payment_date]
   *             properties:
   *               business_id:
   *                 type: string
   *                 format: uuid
   *               subscription_uuid:
   *                 type: string
   *                 format: uuid
   *               amount:
   *                 type: number
   *                 example: 49.00
   *               payment_method:
   *                 type: string
   *                 enum: [card, bank_transfer, wallet, manual]
   *               payment_provider:
   *                 type: string
   *                 enum: [stripe, paypal, internal, other]
   *               payment_date:
   *                 type: string
   *                 format: date-time
   *               invoice_number:
   *                 type: string
   *                 description: Idempotency key — re-submitting the same invoice_number returns the existing payment
   *               card_uuid:
   *                 type: string
   *                 format: uuid
   *               metadata:
   *                 type: object
   *     responses:
   *       201:
   *         description: Payment created successfully
   *       400:
   *         description: Payment failed or validation error
   */
  static async create(req, res, next) {
    try {
      PaymentValidator.validateCreate(req.body);
      const actor = buildActorContext(req);
      const payment = await PaymentService.createPayment(actor, req.body);
      return res.status(201).json(ApiResponse.success(payment, 'Payment created successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/payments:
   *   get:
   *     summary: Get payment history for a business
   *     tags: [Payments]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: query, name: business_id, required: true, schema: { type: string, format: uuid } }
   *       - { in: query, name: status, schema: { type: string, enum: [pending, succeeded, failed, refunded, cancelled, others] } }
   *       - { in: query, name: subscription_uuid, schema: { type: string, format: uuid } }
   *       - { in: query, name: date_from, schema: { type: string, format: date } }
   *       - { in: query, name: date_to, schema: { type: string, format: date } }
   *       - { in: query, name: page, schema: { type: integer, default: 1 } }
   *       - { in: query, name: limit, schema: { type: integer, default: 20 } }
   *     responses:
   *       200:
   *         description: Payment history
   */
  static async getHistory(req, res, next) {
    try {
      const { business_id } = req.query;
      PaymentValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const result = await PaymentService.getPaymentHistory(business_id, req.query, actor);
      return res.json(ApiResponse.success(result, 'Payment history retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/payments/{uuid}:
   *   get:
   *     summary: Get a single payment by UUID
   *     tags: [Payments]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - { in: path, name: uuid, required: true, schema: { type: string, format: uuid } }
   *       - { in: query, name: business_id, required: true, schema: { type: string, format: uuid } }
   *     responses:
   *       200:
   *         description: Payment details
   *       404:
   *         description: Payment not found
   */
  static async getOne(req, res, next) {
    try {
      PaymentValidator.validateUuid(req.params.uuid, 'payment uuid');
      const { business_id } = req.query;
      PaymentValidator.validateUuid(business_id, 'business_id');
      const actor = buildActorContext(req);
      const payment = await PaymentService.getPaymentByUuid(req.params.uuid, business_id, actor);
      return res.json(ApiResponse.success(payment, 'Payment retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/payments/{uuid}/refund:
   *   post:
   *     summary: Refund a payment (partial or full)
   *     tags: [Payments]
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
   *               refund_amount:
   *                 type: number
   *                 description: Optional — omit for full refund
   *               reason:
   *                 type: string
   *                 example: customer_request
   *     responses:
   *       200:
   *         description: Refund processed
   *       400:
   *         description: Payment not refundable or invalid amount
   */
  static async refund(req, res, next) {
    try {
      PaymentValidator.validateUuid(req.params.uuid, 'payment uuid');
      PaymentValidator.validateRefund(req.body);
      const actor = buildActorContext(req);
      const payment = await PaymentService.refundPayment(actor, req.params.uuid, req.body);
      return res.json(ApiResponse.success(payment, 'Refund processed successfully'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * @swagger
   * /cs/api/v1/payments/{uuid}/attach:
   *   patch:
   *     summary: Attach a payment to a subscription (admin utility)
   *     tags: [Payments]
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
   *             required: [subscription_uuid]
   *             properties:
   *               subscription_uuid:
   *                 type: string
   *                 format: uuid
   *     responses:
   *       200:
   *         description: Payment attached to subscription
   */
  static async attach(req, res, next) {
    try {
      PaymentValidator.validateUuid(req.params.uuid, 'payment uuid');
      PaymentValidator.validateUuid(req.body.subscription_uuid, 'subscription_uuid');
      const actor = buildActorContext(req);
      const payment = await PaymentService.attachPaymentToSubscription(
        req.params.uuid,
        req.body.subscription_uuid,
        actor,
      );
      return res.json(
        ApiResponse.success(payment, 'Payment attached to subscription successfully'),
      );
    } catch (err) {
      next(err);
    }
  }
}

module.exports = PaymentController;
