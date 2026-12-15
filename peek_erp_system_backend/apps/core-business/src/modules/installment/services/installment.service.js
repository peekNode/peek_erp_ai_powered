const { sequelize } = require('../../../models');
const installmentPlanRepository = require('../repositories/installmentPlan.repository');
const installmentContractRepository = require('../repositories/installmentContract.repository');
const installmentPaymentRepository = require('../repositories/installmentPayment.repository');
const cashProcessor = require('../../finance/processors/cash.processor');
const bankProcessor = require('../../finance/processors/bank.processor');
const { generateCode } = require('../../../utils/codeGenerator');
const { uniqueRef } = require('../../../utils/uniqueRef');
const {
  calculateMonthlyPayment,
  calculateImpliedRate,
  calculateTotalPayable,
} = require('../../../utils/installmentCalculator');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class InstallmentService {
  // ── Plans ──────────────────────────────────────────────────────────────────

  /**
   * Create or update a plan for a product.
   * If `monthly_payment` is provided, we calculate the implied rate.
   * If `interest_rate` is provided (and monthly_payment is not), we calculate the EMI.
   */
  async upsertPlan(businessId, branchId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const {
        product_uuid,
        base_selling_price,
        down_payment,
        period_months,
        interest_rate,
        monthly_payment,
      } = payload;

      const principal = parseFloat(base_selling_price) - parseFloat(down_payment);
      if (principal <= 0)
        throw ApiError.badRequest('Down payment cannot exceed the base selling price.');

      let resolvedRate = parseFloat(interest_rate) || 0;
      let resolvedEmi = parseFloat(monthly_payment) || 0;

      if (resolvedEmi > 0 && resolvedRate === 0) {
        resolvedRate = calculateImpliedRate(principal, period_months, resolvedEmi);
      } else {
        resolvedEmi = calculateMonthlyPayment(principal, resolvedRate, period_months);
      }

      const totalPayable = calculateTotalPayable(
        parseFloat(down_payment),
        resolvedEmi,
        period_months,
      );

      const planCode = await generateCode('PLAN', businessId, installmentPlanRepository);

      const plan = await installmentPlanRepository.upsertForProduct(
        businessId,
        product_uuid,
        {
          plan_code: planCode,
          business_id: businessId,
          branch_id: branchId,
          product_uuid,
          purchase_item_uuid: payload.purchase_item_uuid || null,
          base_selling_price: parseFloat(base_selling_price),
          down_payment: parseFloat(down_payment),
          period_months: parseInt(period_months),
          interest_rate: resolvedRate,
          monthly_payment: resolvedEmi,
          total_payable: totalPayable,
          is_active: true,
          created_by: userId,
        },
        t,
      );

      await t.commit();
      return plan;
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }

  async getPlanForProduct(businessId, productUuid) {
    return await installmentPlanRepository.findByBusinessAndProduct(businessId, productUuid);
  }

  async listPlans(businessId, query) {
    const { page = 1, limit = 20 } = query;
    const offset = (page - 1) * limit;
    const { count, rows } = await installmentPlanRepository.findAllForBusiness(businessId, {
      limit,
      offset,
    });
    return { plans: rows, meta: { total: count, page, limit } };
  }

  // ── Contracts ──────────────────────────────────────────────────────────────

  async listContracts(businessId, query) {
    const { page = 1, limit = 20, status, customer_uuid, search } = query;
    const offset = (page - 1) * limit;
    const { count, rows } = await installmentContractRepository.findAllPaginated(businessId, {
      limit,
      offset,
      status,
      customer_uuid,
      search,
    });
    const summary = await installmentContractRepository.countByStatus(businessId);
    return { contracts: rows, summary, meta: { total: count, page, limit } };
  }

  async getContract(uuid, businessId) {
    const contract = await installmentContractRepository.findByUuid(uuid, businessId);
    if (!contract) throw ApiError.notFound('Installment contract not found.');
    return contract;
  }

  async updateContractStatus(uuid, businessId, status) {
    const t = await sequelize.transaction();
    try {
      const contract = await installmentContractRepository.findByUuidLock(uuid, businessId, t);
      if (!contract) throw ApiError.notFound('Contract not found.');
      if (contract.status === 'completed')
        throw ApiError.badRequest('Contract is already completed.');
      await installmentContractRepository.updateStatus(uuid, status, t);
      await t.commit();
      return { uuid, status };
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }

  // ── Payments ───────────────────────────────────────────────────────────────

  /**
   * Record a monthly installment payment.
   * - Validates payment is pending
   * - Records cash / bank transaction
   * - Marks payment as paid
   * - Checks if all payments are done → contract becomes 'completed'
   */
  async recordPayment(contractUuid, paymentUuid, businessId, branchId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const contract = await installmentContractRepository.findByUuidLock(
        contractUuid,
        businessId,
        t,
      );
      if (!contract) throw ApiError.notFound('Contract not found.');
      if (contract.status !== 'active') {
        throw ApiError.badRequest(`Cannot record payment for a ${contract.status} contract.`);
      }

      const payment = await installmentPaymentRepository.findByUuidLock(paymentUuid, t);
      if (!payment || payment.contract_uuid !== contractUuid) {
        throw ApiError.notFound('Payment installment not found.');
      }
      if (payment.status === 'paid') throw ApiError.badRequest('This installment is already paid.');

      const { payment_method, bank_uuid, paid_amount } = payload;
      const amount = parseFloat(paid_amount || payment.amount);
      const txRef = uniqueRef('INST');

      if (payment_method === 'cash') {
        await cashProcessor.processCashTransaction(
          businessId,
          {
            transaction_code: txRef,
            transaction_type: 'in',
            amount,
            branch_id: branchId,
            connected_party_type: contract.customer_uuid ? 'customer' : null,
            connected_party_uuid: contract.customer_uuid || null,
            reason: `Installment #${payment.payment_number} for contract ${contract.contract_code}`,
            created_by: userId,
          },
          t,
        );
      } else if (payment_method === 'bank') {
        if (!bank_uuid) throw ApiError.badRequest('bank_uuid required for bank payment.');
        await bankProcessor.processTransaction(
          bank_uuid,
          businessId,
          {
            transaction_code: txRef,
            transaction_type: 'credit',
            amount,
            reference_type: 'installment_payment',
            reference_uuid: paymentUuid,
            reason: `Installment #${payment.payment_number} for contract ${contract.contract_code}`,
            created_by: userId,
          },
          t,
        );
      } else {
        throw ApiError.badRequest(
          `Unsupported payment method: ${payment_method}. Use cash or bank.`,
        );
      }

      await installmentPaymentRepository.update(
        paymentUuid,
        {
          status: 'paid',
          paid_at: new Date(),
          paid_amount: amount,
          payment_method,
          transaction_ref: txRef,
        },
        t,
      );

      await installmentContractRepository.incrementPaidInstallments(contractUuid, t);

      const remaining = await installmentPaymentRepository.countPendingByContract(contractUuid, t);
      if (remaining === 0) {
        await installmentContractRepository.updateStatus(contractUuid, 'completed', t);
        logger.info(
          `InstallmentService: Contract ${contract.contract_code} fully paid — marked completed.`,
        );
      }

      await t.commit();
      return { paid: true, remaining };
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }

  // ── Calculator endpoint ────────────────────────────────────────────────────

  calculate(payload) {
    const { principal, annual_rate, months, monthly_payment } = payload;
    const p = parseFloat(principal);
    const n = parseInt(months);

    if (monthly_payment) {
      const emi = parseFloat(monthly_payment);
      const rate = calculateImpliedRate(p, n, emi);
      const total = calculateTotalPayable(0, emi, n);
      return { monthly_payment: emi, interest_rate: rate, total_payable: total };
    }

    const r = parseFloat(annual_rate) || 0;
    const emi = calculateMonthlyPayment(p, r, n);
    const total = calculateTotalPayable(0, emi, n);
    return { monthly_payment: emi, interest_rate: r, total_payable: total };
  }
}

module.exports = new InstallmentService();
