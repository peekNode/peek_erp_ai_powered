const purchaseRepository = require('../repositories/purchase.repository');
const purchaseProcessor = require('../processors/purchase.processor');
const purchaseOrchestrator = require('../orchestrators/purchase.orchestrator');
const cashProcessor = require('../../finance/processors/cash.processor');
const bankProcessor = require('../../finance/processors/bank.processor');
const creditRepository = require('../../finance/repositories/credit.repository');
const creditService = require('../../finance/services/credit.service');
const chequeRepository = require('../../finance/repositories/cheque.repository');
const installmentPlanRepository = require('../../installment/repositories/installmentPlan.repository');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { generateCode } = require('../../../utils/codeGenerator');
const {
  calculateMonthlyPayment,
  calculateImpliedRate,
  calculateTotalPayable,
} = require('../../../utils/installmentCalculator');
const logger = require('../../../globals/logger');

class PurchaseService {
  async createPurchase(businessId, branchId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      if (!payload.items || payload.items.length === 0) {
        throw ApiError.badRequest('A Purchase requires at least one Item.');
      }

      let computedGross = 0;
      payload.items.forEach((item) => {
        computedGross +=
          parseFloat(item.quantity) * parseFloat(item.purchase_price) -
          (parseFloat(item.discount_per_item) || 0);
      });
      const computedTotalDiscount = parseFloat(payload.total_discount) || 0;
      const finalComputedTotal = Math.max(computedGross - computedTotalDiscount, 0);

      let purchase_no = payload.purchase_no;
      if (!purchase_no) {
        purchase_no = await generateCode('PO', businessId, purchaseRepository);
      }

      const data = {
        purchase_no,
        business_id: businessId,
        branch_id: branchId,
        supplier_uuid: payload.supplier_uuid,
        total_amount: finalComputedTotal,
        gross_amount: computedGross,
        total_discount: computedTotalDiscount,
        status: payload.status || 'ordered',
        purchased_at: payload.purchased_at || new Date(),
        created_by: userId,
      };

      const result = await purchaseRepository.createWithItems(data, payload.items, t);

      // Save installment plans for items that define one
      const itemsWithPlans = payload.items.filter((i) => i.installment_plan);
      for (const item of itemsWithPlans) {
        const plan = item.installment_plan;
        const principal = parseFloat(item.selling_price) - parseFloat(plan.down_payment);
        let rate = parseFloat(plan.interest_rate) || 0;
        let emi = parseFloat(plan.monthly_payment) || 0;

        if (emi > 0 && rate === 0) {
          rate = calculateImpliedRate(principal, plan.period_months, emi);
        } else {
          emi = calculateMonthlyPayment(principal, rate, plan.period_months);
        }
        const totalPayable = calculateTotalPayable(
          parseFloat(plan.down_payment),
          emi,
          plan.period_months,
        );
        const planCode = await generateCode('PLAN', businessId, installmentPlanRepository);

        await installmentPlanRepository.upsertForProduct(
          businessId,
          item.stock_uuid,
          {
            plan_code: planCode,
            business_id: businessId,
            branch_id: branchId,
            product_uuid: item.stock_uuid,
            base_selling_price: parseFloat(item.selling_price),
            down_payment: parseFloat(plan.down_payment),
            period_months: parseInt(plan.period_months),
            interest_rate: rate,
            monthly_payment: emi,
            total_payable: totalPayable,
            is_active: true,
            created_by: userId,
          },
          t,
        );
      }

      await t.commit();
      logger.info(`Purchase Order ${purchase_no} created.`);
      return result;
    } catch (e) {
      await t.rollback();
      logger.error(`Purchase creation failed: ${e.message}`);
      throw e;
    }
  }

  async listPurchases(businessId, query) {
    const { page, limit, supplier_uuid, status, start_date, end_date, search } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await purchaseRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      supplier_uuid,
      status,
      start_date,
      end_date,
      search,
    });

    return {
      purchases: rows,
      summary: await purchaseRepository.summary(businessId),
      meta: { total: count, page, limit },
    };
  }

  async getPurchase(uuid, businessId) {
    const purchase = await purchaseRepository.findByUuidAndBusiness(uuid, businessId);
    if (!purchase) throw ApiError.notFound('Purchase not found');
    return purchase;
  }

  async markReceived(uuid, businessId) {
    const t = await sequelize.transaction();
    try {
      const executed = await purchaseOrchestrator.executeReceive(uuid, businessId, t);
      await t.commit();
      return executed;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  /**
   * Atomically: receive the purchase (stock + analytics) + record payment.
   * All operations share a single DB transaction — nothing is committed if any step fails.
   */
  async completePurchase(uuid, businessId, branchId, userId, paymentPayload) {
    const t = await sequelize.transaction();
    try {
      // 1. Receive purchase — locks purchase row, creates stock movements, updates CurrentStock + analytics
      const purchase = await purchaseOrchestrator.executeReceive(uuid, businessId, t);

      const {
        payment_type,
        amount,
        bank_uuid,
        due_date,
        cheque_no,
        issued_date,
        reason,
        reference_no,
        paid_now,
        paid_now_method,
      } = paymentPayload;

      const ts = Date.now();
      const shortId = uuid.slice(-6).toUpperCase();

      // 2. Record payment — all within the same transaction
      if (payment_type === 'cash') {
        await cashProcessor.processCashTransaction(
          businessId,
          {
            transaction_code: `CX-PO-${shortId}-${ts}`,
            transaction_type: 'out',
            amount,
            connected_party_type: 'supplier',
            connected_party_uuid: purchase.supplier_uuid,
            reason: reason || `Purchase payment ${purchase.purchase_no}`,
            branch_id: branchId,
            created_by: userId,
          },
          t,
        );
      } else if (payment_type === 'bank') {
        if (!bank_uuid) throw ApiError.badRequest('bank_uuid is required for bank payment');
        await bankProcessor.processTransaction(
          bank_uuid,
          businessId,
          {
            transaction_code: `BX-PO-${shortId}-${ts}`,
            transaction_type: 'debit',
            amount,
            reference_type: 'purchase',
            reference_uuid: uuid,
            reason: reason || `Purchase payment ${purchase.purchase_no}`,
            created_by: userId,
          },
          t,
        );
      } else if (payment_type === 'credit') {
        if (!due_date) throw ApiError.badRequest('due_date is required for credit payment');
        const credit_code = await generateCode('CRD', businessId, creditRepository);
        const credit = await creditRepository.create(
          {
            credit_code,
            business_id: businessId,
            branch_id: branchId,
            credit_type: 'payable',
            amount,
            connected_party_type: 'supplier',
            connected_party_uuid: purchase.supplier_uuid,
            start_date: new Date(),
            due_date,
            status: 'active',
            created_by: userId,
          },
          t,
        );
        // part paid to the supplier now: the first payment on the credit
        await creditService.payOnOpen(
          credit,
          businessId,
          userId,
          { amount: paid_now, method: paid_now_method, bank_uuid, ref: purchase.purchase_no },
          t,
        );
      } else if (payment_type === 'cheque') {
        if (!cheque_no) throw ApiError.badRequest('cheque_no is required for cheque payment');
        if (!bank_uuid) throw ApiError.badRequest('bank_uuid is required for cheque payment');
        if (!issued_date) throw ApiError.badRequest('issued_date is required for cheque payment');
        await chequeRepository.create(
          {
            cheque_no: reference_no || cheque_no,
            business_id: businessId,
            branch_id: branchId,
            bank_uuid,
            issued_date,
            due_date: due_date || null,
            amount,
            transaction_type: 'out',
            status: 'issued',
            reason: reason || `Purchase payment ${purchase.purchase_no}`,
            connected_party_type: 'supplier',
            connected_party_uuid: purchase.supplier_uuid,
            created_by: userId,
          },
          t,
        );
      } else {
        throw ApiError.badRequest(`Unsupported payment_type: ${payment_type}`);
      }

      await t.commit();
      logger.info(`Purchase ${purchase.purchase_no} completed with ${payment_type} payment.`);
      return { purchase_no: purchase.purchase_no };
    } catch (e) {
      await t.rollback();
      logger.error(`completePurchase failed for ${uuid}: ${e.message}`);
      throw e;
    }
  }

  async cancelPurchase(uuid, businessId) {
    const t = await sequelize.transaction();
    try {
      await purchaseProcessor.attemptCancel(uuid, businessId, t);
      await t.commit();
      return true;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }
}

module.exports = new PurchaseService();
