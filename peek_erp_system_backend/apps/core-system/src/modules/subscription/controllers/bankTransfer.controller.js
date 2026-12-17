'use strict';

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const { buildActorContext } = require('../../../middlewares/rbac.middleware');
const { Payment, sequelize } = require('../../../models');
const { PAYMENT_METHOD, PAYMENT_PROVIDER, PAYMENT_STATUS, NOTIFICATION_TYPE } = require('../constants/subscription.constants');
const SubscriptionService = require('../services/subscription.service');
const { notify } = require('../services/subscriptionNotifier.service');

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
      } = req.body || {};
      if (!business_id) throw ApiError.badRequest('business_id is required', 'VALIDATION_ERROR');
      if (!subscription_plan_uuid)
        throw ApiError.badRequest('subscription_plan_uuid is required', 'VALIDATION_ERROR');
      const file = req.file;
      if (!file) throw ApiError.badRequest('receipt file is required', 'VALIDATION_ERROR');

      // Price and currency come from the plan; the form only says how much was transferred
      const quote = await SubscriptionService.quote(actor, business_id, subscription_plan_uuid);
      const { currency } = quote;
      const amt = amount === undefined || amount === '' ? quote.amount : Number(amount);
      if (!Number.isFinite(amt) || amt < quote.amount) {
        throw ApiError.badRequest(
          `The ${quote.plan.name} plan costs ${currency} ${quote.amount}. Please transfer the full amount.`,
          'AMOUNT_TOO_LOW',
        );
      }
      const waiting = await Payment.count({ where: { business_id, review_status: 'pending_review' } });
      if (waiting) {
        throw ApiError.conflict('A bank transfer of this business is already being checked', 'PAYMENT_IN_REVIEW');
      }
      const now = new Date();

      const t = await sequelize.transaction();
      try {
        const subscription = await SubscriptionService.createPending(actor, business_id, quote, t);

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
        notify(business_id, {
          type: NOTIFICATION_TYPE.BANK_TRANSFER_SUBMITTED,
          title: 'Bank transfer submitted',
          message: `A bank transfer of ${currency} ${amt} for the ${quote.plan.name} plan is waiting to be checked by the super admin.`,
        });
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
        include: [
          { association: 'subscription', paranoid: false, include: [{ association: 'plan', paranoid: false }, { association: 'business', attributes: ['uuid', 'name'] }] },
        ],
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

        const subscription = await SubscriptionService.activatePaid(payment, t);

        await t.commit();
        SubscriptionService.announceRenewed(subscription);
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
        notify(payment.business_id, {
          type: NOTIFICATION_TYPE.BANK_TRANSFER_REJECTED,
          title: 'Bank transfer rejected',
          message: `The bank transfer for the subscription was rejected.${note ? ` Reason: ${note}` : ''} Please send it again.`,
          priority: 'HIGH',
          email: true,
        });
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
