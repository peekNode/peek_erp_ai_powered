'use strict';

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');
const { Payment, Subscription, SubscriptionPlan, sequelize } = require('../../../models');
const {
  PAYMENT_METHOD,
  PAYMENT_PROVIDER,
  PAYMENT_STATUS,
  SUBSCRIPTION_STATUS,
  BILLING_CYCLE_DAYS,
} = require('../constants/subscription.constants');
const {
  notifyBankTransferSubmitted,
  notifyBankTransferApproved,
  notifyBankTransferRejected,
} = require('../../../services/notificationClient.service');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function saveReceipt({ businessId, originalName, buffer }) {
  const safeName = String(originalName || 'receipt').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${Date.now()}_${safeName}`;
  const relDir = path.join('bank-transfer-receipts', businessId);
  const absDir = path.join(process.cwd(), 'uploads', relDir);
  ensureDir(absDir);
  const absPath = path.join(absDir, fileName);
  fs.writeFileSync(absPath, buffer);
  const publicUrl = `/cs/static/${relDir}/${fileName}`.replace(/\\/g, '/');
  return { publicUrl, absPath };
}

function calcNextBillingDate(fromDate, billingCycle) {
  const days = BILLING_CYCLE_DAYS[billingCycle] || 30;
  const date = new Date(fromDate);
  date.setDate(date.getDate() + days);
  return date;
}

class BankTransferController {
  // POST /cs/api/v1/subscriptions/bank-transfer/submit (multipart)
  static async submit(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const {
        business_id,
        subscription_plan_uuid,
        bank_reference,
        payer_name,
        amount,
        currency_code,
      } = req.body || {};
      if (!business_id) throw ApiError.badRequest('business_id is required', 'VALIDATION_ERROR');
      if (!subscription_plan_uuid)
        throw ApiError.badRequest('subscription_plan_uuid is required', 'VALIDATION_ERROR');
      const file = req.file;
      if (!file) throw ApiError.badRequest('receipt file is required', 'VALIDATION_ERROR');

      const plan = await SubscriptionPlan.findByPk(subscription_plan_uuid);
      if (!plan) throw ApiError.notFound('Subscription plan not found', 'PLAN_NOT_FOUND');
      if (!plan.is_active) throw ApiError.badRequest('Plan is inactive', 'PLAN_INACTIVE');

      const now = new Date();
      const nextBilling = calcNextBillingDate(now, plan.billing_cycle);
      const currency = String(currency_code || 'USD').toUpperCase();
      const amt =
        amount !== undefined ? parseFloat(String(amount)) : parseFloat(String(plan.price || 0));
      if (!Number.isFinite(amt) || amt <= 0)
        throw ApiError.badRequest('amount must be > 0', 'VALIDATION_ERROR');

      const t = await sequelize.transaction();
      try {
        const subscription = await Subscription.create(
          {
            business_id,
            subscription_plan_uuid,
            status: SUBSCRIPTION_STATUS.SUSPENDED,
            start_date: now,
            end_date: null,
            next_billing_date: nextBilling,
            trial_ends_at: null,
            grace_period_ends_at: null,
            auto_renew: true,
            price_at_subscription: plan.price ?? amt,
            currency_code: currency,
            discount_percentage: 0,
            tax_percentage: 0,
            created_by: actor.userUuid,
          },
          { userId: actor.userUuid, transaction: t },
        );

        const { publicUrl } = saveReceipt({
          businessId: business_id,
          originalName: file.originalname,
          buffer: file.buffer,
        });

        const payment = await Payment.create(
          {
            business_id,
            subscription_uuid: subscription.uuid,
            amount: amt,
            payment_method: PAYMENT_METHOD.BANK_TRANSFER,
            payment_provider: PAYMENT_PROVIDER.OTHER,
            payment_status: PAYMENT_STATUS.PENDING,
            payment_date: now,
            invoice_number: `bank_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
            metadata: { kind: 'bank_transfer_submission', plan_uuid: subscription_plan_uuid },
            bank_reference: bank_reference || null,
            payer_name: payer_name || null,
            receipt_url: publicUrl,
            review_status: 'pending_review',
            created_by: actor.userUuid,
          },
          { userId: actor.userUuid, transaction: t },
        );

        await t.commit();
        notifyBankTransferSubmitted(business_id, amt, currency);
        return res
          .status(201)
          .json(ApiResponse.success({ payment, subscription }, 'Bank transfer submitted'));
      } catch (e) {
        await t.rollback();
        throw e;
      }
    } catch (e) {
      next(e);
    }
  }

  // GET /cs/api/v1/admin/bank-transfers?status=pending_review
  static async listPending(req, res, next) {
    try {
      const status = req.query?.status || 'pending_review';
      const rows = await Payment.findAll({
        where: { payment_method: PAYMENT_METHOD.BANK_TRANSFER, review_status: status },
        order: [['created_at', 'DESC']],
        limit: 200,
        include: [{ association: 'subscription' }],
      });
      return res.json(ApiResponse.success(rows, 'Bank transfer submissions retrieved'));
    } catch (e) {
      next(e);
    }
  }

  // POST /cs/api/v1/admin/bank-transfers/:uuid/approve
  static async receipt(req, res, next) {
    try {
      const payment = await Payment.findByPk(req.params.uuid, { attributes: ['receipt_url'] });
      const prefix = '/cs/static/';
      if (!payment?.receipt_url?.startsWith(prefix)) throw ApiError.notFound('Receipt not found');
      const root = path.join(process.cwd(), 'uploads', 'bank-transfer-receipts');
      const file = path.resolve(process.cwd(), 'uploads', payment.receipt_url.slice(prefix.length));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
        throw ApiError.notFound('Receipt not found');
      }
      // Uploaded by tenants: only show pictures and PDFs, anything else is a download
      const inline = /\.(png|jpe?g|webp|gif|pdf)$/i.test(file);
      res.setHeader('Content-Disposition', inline ? 'inline' : 'attachment');
      if (!inline) res.type('application/octet-stream');
      return res.sendFile(file);
    } catch (err) {
      return next(err);
    }
  }

  static async approve(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const uuid = req.params.uuid;
      const note = req.body?.review_note || null;
      const t = await sequelize.transaction();
      try {
        const payment = await Payment.findByPk(uuid, { transaction: t, lock: t.LOCK.UPDATE });
        if (!payment) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');
        if (payment.payment_method !== PAYMENT_METHOD.BANK_TRANSFER)
          throw ApiError.badRequest('Not a bank transfer payment', 'VALIDATION_ERROR');
        if (payment.review_status !== 'pending_review')
          throw ApiError.conflict('Payment is not pending review', 'INVALID_STATE');

        const subscription = await Subscription.findByPk(payment.subscription_uuid, {
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (!subscription)
          throw ApiError.notFound('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');

        await payment.update(
          {
            review_status: 'approved',
            reviewed_by: actor.userUuid,
            reviewed_at: new Date(),
            review_note: note,
            payment_status: PAYMENT_STATUS.SUCCEEDED,
          },
          { transaction: t },
        );

        await subscription.update(
          { status: SUBSCRIPTION_STATUS.ACTIVE, grace_period_ends_at: null },
          { transaction: t },
        );

        await t.commit();
        notifyBankTransferApproved(
          subscription.business_id,
          parseFloat(payment.amount),
          subscription.currency_code || 'USD',
        );
        return res.json(ApiResponse.success({ payment, subscription }, 'Payment approved'));
      } catch (e) {
        await t.rollback();
        throw e;
      }
    } catch (e) {
      next(e);
    }
  }

  // POST /cs/api/v1/admin/bank-transfers/:uuid/reject
  static async reject(req, res, next) {
    try {
      const actor = buildActorContext(req);
      const uuid = req.params.uuid;
      const note = req.body?.review_note || null;
      const t = await sequelize.transaction();
      try {
        const payment = await Payment.findByPk(uuid, { transaction: t, lock: t.LOCK.UPDATE });
        if (!payment) throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');
        if (payment.payment_method !== PAYMENT_METHOD.BANK_TRANSFER)
          throw ApiError.badRequest('Not a bank transfer payment', 'VALIDATION_ERROR');
        if (payment.review_status !== 'pending_review')
          throw ApiError.conflict('Payment is not pending review', 'INVALID_STATE');

        await payment.update(
          {
            review_status: 'rejected',
            reviewed_by: actor.userUuid,
            reviewed_at: new Date(),
            review_note: note,
            payment_status: PAYMENT_STATUS.FAILED,
            failure_reason: note || 'Rejected',
          },
          { transaction: t },
        );

        await t.commit();
        notifyBankTransferRejected(payment.business_id, note);
        return res.json(ApiResponse.success(payment, 'Payment rejected'));
      } catch (e) {
        await t.rollback();
        throw e;
      }
    } catch (e) {
      next(e);
    }
  }
}

module.exports = BankTransferController;
