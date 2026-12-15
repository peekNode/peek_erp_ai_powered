const { sequelize } = require('../../../models');
const installmentPlanRepository = require('../repositories/installmentPlan.repository');
const installmentContractRepository = require('../repositories/installmentContract.repository');
const installmentPaymentRepository = require('../repositories/installmentPayment.repository');
const installmentReceiptRepository = require('../repositories/installmentReceipt.repository');
const cashProcessor = require('../../finance/processors/cash.processor');
const bankProcessor = require('../../finance/processors/bank.processor');
const { generateCode } = require('../../../utils/codeGenerator');
const { uniqueRef } = require('../../../utils/uniqueRef');
const {
  calculateMonthlyPayment,
  calculateImpliedRate,
  calculateTotalPayable,
} = require('../../../utils/installmentCalculator');
const {
  dateIn,
  openInstallments,
  summarize,
  allocate,
  toCents,
  toAmount,
  owed,
} = require('../../../utils/installmentCollection');
const settingsCache = require('../../../services/settings.cache');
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
    const context = await this._arrearsRules(businessId);
    return {
      contracts: rows.map((c) => this._withDue(c, context)),
      summary,
      meta: { total: count, page, limit },
    };
  }

  async getContract(uuid, businessId) {
    const contract = await installmentContractRepository.findByUuid(uuid, businessId);
    if (!contract) throw ApiError.notFound('Installment contract not found.');
    return contract;
  }

  /** A contract with what is owed today and the receipts. */
  async getContractDetails(uuid, businessId) {
    const contract = await this.getContract(uuid, businessId);
    const [context, receipts] = await Promise.all([
      this._arrearsRules(businessId),
      installmentReceiptRepository.findByContract(uuid, businessId),
    ]);
    return { ...this._withDue(contract, context), receipts, arrears_rules: context.rules };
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

  /** Arrears interest, special tax and free days that the business chose, and its date today. */
  async _arrearsRules(businessId) {
    await settingsCache.ensureBusiness(businessId);
    const number = (key, fallback) =>
      Math.max(0, Number(settingsCache.getForBusiness(businessId, `Installment.${key}`, fallback)) || 0);
    return {
      today: dateIn(settingsCache.getForBusiness(businessId, 'General.timezone', 'Asia/Colombo')),
      rules: {
        monthlyRate: number('arrears_interest_rate', 0),
        taxRate: number('arrears_tax_percentage', 0),
        freeDays: Math.floor(number('arrears_free_days', 0)),
      },
    };
  }

  /** The contract as plain data, with what is owed today in total and per instalment. */
  _withDue(contract, { today, rules }) {
    const data = contract.toJSON();
    data.payments = (data.payments || []).sort((a, b) => a.payment_number - b.payment_number);
    if (data.status !== 'active') return data;
    const open = openInstallments(data.payments, today, rules);
    const byUuid = new Map(open.map((i) => [i.uuid, i]));
    data.due = summarize(open);
    data.payments = data.payments.map((p) => {
      const i = byUuid.get(p.uuid);
      return i
        ? {
            ...p,
            when: i.when,
            overdue_days: i.overdue_days,
            left: toAmount(i.left),
            interest_due: toAmount(i.interest),
            tax_due: toAmount(i.tax),
          }
        : p;
    });
    return data;
  }

  /** Shows how an amount would be divided. Saves nothing. */
  async previewPayment(contractUuid, businessId, amount) {
    const contract = await this.getContract(contractUuid, businessId);
    if (contract.status !== 'active') {
      throw ApiError.badRequest(`Cannot record payment for a ${contract.status} contract.`);
    }
    const { today, rules } = await this._arrearsRules(businessId);
    const open = openInstallments(contract.payments, today, rules);
    const { total_left: totalLeft } = summarize(open);
    if (toCents(amount) > toCents(totalLeft)) {
      throw ApiError.badRequest(`The customer owes only ${totalLeft.toFixed(2)} in total.`);
    }
    return {
      ...allocate(open, amount),
      balance_after: toAmount(toCents(totalLeft) - toCents(amount)),
    };
  }

  /**
   * Receive money for a contract: any amount from 0.01 up to everything that is left.
   * Arrears with their interest and tax are settled first, then this month; what is left over
   * reduces the next instalments. See utils/installmentCollection.js.
   *
   * With `paymentUuid` and no amount, everything up to and including that instalment is paid.
   */
  async recordPayment(contractUuid, paymentUuid, businessId, branchId, userId, payload) {
    const { payment_method, bank_uuid, paid_amount } = payload;
    const { today, rules } = await this._arrearsRules(businessId);

    const t = await sequelize.transaction();
    try {
      const contract = await installmentContractRepository.findByUuidLock(contractUuid, businessId, t);
      if (!contract) throw ApiError.notFound('Contract not found.');
      if (contract.status !== 'active') {
        throw ApiError.badRequest(`Cannot record payment for a ${contract.status} contract.`);
      }

      const rows = await installmentPaymentRepository.findOpenByContractLock(contractUuid, t);
      const open = openInstallments(rows, today, rules);
      const target = paymentUuid && open.find((i) => i.uuid === paymentUuid);
      if (paymentUuid && !target) {
        const payment = await installmentPaymentRepository.findByUuidLock(paymentUuid, t);
        if (!payment || payment.contract_uuid !== contractUuid) {
          throw ApiError.notFound('Payment installment not found.');
        }
        throw ApiError.badRequest('This installment is already paid.');
      }

      const amount = paid_amount
        ? toCents(paid_amount)
        : target && open.filter((i) => i.number <= target.number).reduce((s, i) => s + owed(i), 0);
      if (!amount) throw ApiError.badRequest('Enter the amount that the customer pays.');
      const totalLeft = open.reduce((s, i) => s + owed(i), 0);
      if (amount > totalLeft) {
        throw ApiError.badRequest(`The customer owes only ${toAmount(totalLeft).toFixed(2)} in total.`);
      }

      const division = allocate(open, toAmount(amount));
      const txRef = uniqueRef('INST');
      const numbers = division.lines.map((l) => `#${l.number}`).join(', ');
      const reason =
        `Installment ${numbers.length > 120 ? `#${division.lines[0].number} and later` : numbers} for contract ${contract.contract_code}` +
        (division.interest + division.tax > 0
          ? ` (arrears interest ${division.interest.toFixed(2)}, tax ${division.tax.toFixed(2)})`
          : '');

      if (payment_method === 'cash') {
        await cashProcessor.processCashTransaction(
          businessId,
          {
            transaction_code: txRef,
            transaction_type: 'in',
            amount: toAmount(amount),
            branch_id: branchId,
            connected_party_type: contract.customer_uuid ? 'customer' : null,
            connected_party_uuid: contract.customer_uuid || null,
            reason,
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
            amount: toAmount(amount),
            reference_type: 'installment_payment',
            reference_uuid: division.lines[0].uuid,
            reason,
            created_by: userId,
          },
          t,
        );
      } else {
        throw ApiError.badRequest(`Unsupported payment method: ${payment_method}. Use cash or bank.`);
      }

      const plus = (value, extra) => toAmount(toCents(value) + toCents(extra));
      let completed = 0;
      for (const line of division.lines) {
        const row = rows.find((r) => r.uuid === line.uuid);
        const i = open.find((o) => o.uuid === line.uuid);
        const done = toCents(line.still_open) === 0;
        if (done) completed += 1;
        await installmentPaymentRepository.update(
          line.uuid,
          {
            status: done ? 'paid' : 'pending',
            paid_at: done ? new Date() : null,
            paid_amount: plus(row.paid_amount, line.principal),
            arrears_interest: plus(row.arrears_interest, toAmount(i.newInterest)),
            arrears_interest_paid: plus(row.arrears_interest_paid, line.interest),
            arrears_tax: plus(row.arrears_tax, toAmount(i.newTax)),
            arrears_tax_paid: plus(row.arrears_tax_paid, line.tax),
            interest_upto: i.when === 'arrears' ? today : row.interest_upto,
            payment_method,
            transaction_ref: txRef,
          },
          t,
        );
      }

      const receipt = await installmentReceiptRepository.create(
        {
          receipt_code: await generateCode('HPR', businessId, installmentReceiptRepository),
          business_id: businessId,
          branch_id: branchId,
          contract_uuid: contractUuid,
          amount: toAmount(amount),
          principal_amount: division.principal,
          interest_amount: division.interest,
          tax_amount: division.tax,
          advance_amount: division.advance,
          balance_after: toAmount(totalLeft - amount),
          payment_method,
          bank_uuid: payment_method === 'bank' ? bank_uuid : null,
          transaction_ref: txRef,
          lines: division.lines,
          created_by: userId,
        },
        t,
      );

      if (completed) {
        await installmentContractRepository.incrementPaidInstallments(contractUuid, completed, t);
      }
      const remaining = rows.length - completed;
      if (remaining === 0) {
        await installmentContractRepository.updateStatus(contractUuid, 'completed', t);
        logger.info(
          `InstallmentService: Contract ${contract.contract_code} fully paid — marked completed.`,
        );
      }

      await t.commit();
      return { paid: true, remaining, receipt };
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
