const installmentService = require('../services/installment.service');
const {
  upsertPlanSchema,
  recordPaymentSchema,
  previewPaymentSchema,
  calculateSchema,
  queryContractsSchema,
} = require('../validators/installment.validator');
const ApiError = require('../../../utils/ApiError');

class InstallmentController {
  // ── Plans ──────────────────────────────────────────────────────────────────

  async upsertPlan(req, res, next) {
    try {
      const { error, value } = upsertPlanSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return next(
          ApiError.badRequest(
            'Validation failed',
            error.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
          ),
        );
      }
      const plan = await installmentService.upsertPlan(
        req.user.business_id,
        req.user.branch_id,
        req.user.user_uuid,
        value,
      );
      return res.status(200).json({ success: true, data: plan });
    } catch (e) {
      next(e);
    }
  }

  async getPlanForProduct(req, res, next) {
    try {
      const plan = await installmentService.getPlanForProduct(
        req.user.business_id,
        req.params.productUuid,
      );
      return res.json({ success: true, data: plan });
    } catch (e) {
      next(e);
    }
  }

  async listPlans(req, res, next) {
    try {
      const result = await installmentService.listPlans(req.user.business_id, req.query);
      return res.json({ success: true, ...result });
    } catch (e) {
      next(e);
    }
  }

  // ── Contracts ──────────────────────────────────────────────────────────────

  async listContracts(req, res, next) {
    try {
      const { error, value } = queryContractsSchema.validate(req.query, { abortEarly: false });
      if (error) return next(ApiError.badRequest('Validation failed'));
      const result = await installmentService.listContracts(req.user.business_id, value);
      return res.json({ success: true, ...result });
    } catch (e) {
      next(e);
    }
  }

  async getContract(req, res, next) {
    try {
      const contract = await installmentService.getContractDetails(
        req.params.id,
        req.user.business_id,
      );
      return res.json({ success: true, data: contract });
    } catch (e) {
      next(e);
    }
  }

  async updateContractStatus(req, res, next) {
    try {
      const { status } = req.body;
      if (!['defaulted', 'cancelled'].includes(status)) {
        return next(ApiError.badRequest('Status must be defaulted or cancelled.'));
      }
      const result = await installmentService.updateContractStatus(
        req.params.id,
        req.user.business_id,
        status,
      );
      return res.json({ success: true, data: result });
    } catch (e) {
      next(e);
    }
  }

  // ── Payments ───────────────────────────────────────────────────────────────

  async recordPayment(req, res, next) {
    try {
      const { error, value } = recordPaymentSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return next(
          ApiError.badRequest(
            'Validation failed',
            error.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
          ),
        );
      }
      const result = await installmentService.recordPayment(
        req.params.id,
        req.params.paymentId || null,
        req.user.business_id,
        req.user.branch_id,
        req.user.user_uuid,
        value,
      );
      return res.json({ success: true, data: result });
    } catch (e) {
      next(e);
    }
  }

  async previewPayment(req, res, next) {
    try {
      const { error, value } = previewPaymentSchema.validate(req.body);
      if (error) return next(ApiError.badRequest('Enter the amount that the customer pays.'));
      const data = await installmentService.previewPayment(
        req.params.id,
        req.user.business_id,
        value.amount,
      );
      return res.json({ success: true, data });
    } catch (e) {
      next(e);
    }
  }

  // ── Calculator ─────────────────────────────────────────────────────────────

  async calculate(req, res, next) {
    try {
      const { error, value } = calculateSchema.validate(req.body, { abortEarly: false });
      if (error) {
        return next(
          ApiError.badRequest(
            'Validation failed',
            error.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
          ),
        );
      }
      const result = installmentService.calculate(value);
      return res.json({ success: true, data: result });
    } catch (e) {
      next(e);
    }
  }
}

module.exports = new InstallmentController();
