const salesProcessor = require('../processors/sales.processor');
const salesRepository = require('../repositories/sales.repository');
const returnRepository = require('../repositories/return.repository');
const quotationRepository = require('../repositories/quotation.repository');

// ── Real cross-domain services ────────────────────────────────────────────────
const stockMovementService = require('../../inventory/services/stockMovement.service');
const stockMovementRepository = require('../../inventory/repositories/stockMovement.repository');
const currentStockRepository = require('../../inventory/repositories/currentStock.repository');
const cashProcessor = require('../../finance/processors/cash.processor');
const bankProcessor = require('../../finance/processors/bank.processor');
const creditRepository = require('../../finance/repositories/credit.repository');
const creditService = require('../../finance/services/credit.service');
const chequeRepository = require('../../finance/repositories/cheque.repository');
const loyaltyProcessor = require('../../customer/processors/loyalty.processor');
const internalAnalyticsService = require('../../analytics/services/internal.service');
const internalNotificationService = require('../../notifications/services/internal.notification.service');
const installmentContractRepository = require('../../installment/repositories/installmentContract.repository');
const installmentPaymentRepository = require('../../installment/repositories/installmentPayment.repository');
const {
  calculateMonthlyPayment,
  calculateImpliedRate,
  calculateTotalPayable,
  buildSchedule,
} = require('../../../utils/installmentCalculator');

const { generateCode } = require('../../../utils/codeGenerator');
const { uniqueRef } = require('../../../utils/uniqueRef');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const settingsCache = require('../../../services/settings.cache');
const { isOwnerRequest } = require('../../../utils/requestContext');
const { Product } = require('../../../models');

/** Run fn once the transaction is saved (right away if it has no commit hook) */
const afterCommit = (t, fn) => (typeof t?.afterCommit === 'function' ? t.afterCommit(fn) : fn());


/** The pricing rule for this bill: who is selling, and the business's discount settings */
async function checkLinePrices(businessId, lockedBatches, nonStockItems) {
  await settingsCache.ensureBusiness(businessId).catch(() => {});
  const allow = settingsCache.getForBusiness(businessId, 'Sales.allow_discounts', true);
  const rules = {
    isOwner: isOwnerRequest(),
    allowDiscounts: !(allow === false || allow === 'false'),
    staffPct: Number(settingsCache.getForBusiness(businessId, 'Sales.max_discount_percentage', 5)),
  };
  const names = await Product.findAll({
    where: { uuid: [...new Set(lockedBatches.map(({ batch }) => batch.product_uuid))] },
    attributes: ['uuid', 'name'],
  }).catch(() => []);
  const nameOf = new Map(names.map((p) => [p.uuid, p.name]));
  salesProcessor.checkPrices(
    [
      // hire purchase lines carry the down payment as their price: the contract covers the rest
      ...lockedBatches
        .filter(({ item }) => !item.use_installment)
        .map(({ item, batch }) => ({
          name: nameOf.get(batch.product_uuid),
          listPrice: batch.selling_price,
          cost: batch.purchase_price,
          minPrice: batch.min_price,
          sellingPrice: item.selling_price,
          discount: item.discount_per_unit,
        })),
      ...nonStockItems.map((i) => ({
        name: i.name,
        listPrice: i.selling_price,
        cost: i.cost_per_unit,
        minPrice: 0,
        sellingPrice: i.selling_price,
        discount: i.discount_per_unit,
      })),
    ],
    rules,
  );
}

class SalesOrchestrator {
  /**
   * EXECUTE SALE — the main POS transaction.
   *
   * Flow:
   *   1. Validate + compute totals (Processor)
   *   2. Lock + verify all stock batches
   *   3. Redeem loyalty points if requested
   *   4. Persist Sale + SalesItems
   *   5. Create StockMovements OUT for each item
   *   6. Process payment (cash / bank / credit / cheque)
   *   7. Earn loyalty points
   *   8. Update analytics (best-effort)
   */
  async executeSale(businessId, branchId, userId, payload, transaction) {
    if (!transaction)
      throw ApiError.internal('SalesOrchestrator requires an explicit transaction.');

    const {
      customer_uuid,
      items,
      non_stock_items,
      payment_method,
      bank_uuid,
      due_date,
      cheque_no,
      issued_date,
      cheque_due_date,
      redeemed_points,
      sold_at,
      paid_now,
      paid_now_method,
    } = payload;

    // ── Step 1: Compute totals ───────────────────────────────────────────────
    const stockItems = Array.isArray(items) ? items : [];
    const nonStockItems = Array.isArray(non_stock_items) ? non_stock_items : [];
    const allLines = [...stockItems, ...nonStockItems];
    const { grossAmount, totalDiscount, totalAmount } = salesProcessor.computeTotals(allLines);

    // ── Step 2: Lock + verify stock availability ─────────────────────────────
    const lockedBatches = [];
    for (const item of stockItems) {
      const batch = await currentStockRepository.findBatchByUuidAndLock(
        item.stock_uuid,
        transaction,
      );
      if (!batch) {
        throw ApiError.badRequest(`Stock batch not found: ${item.stock_uuid}`);
      }
      if (parseFloat(batch.available_quantity) < parseFloat(item.quantity)) {
        throw ApiError.badRequest(
          `Insufficient stock. Available: ${batch.available_quantity}, Requested: ${item.quantity}`,
        );
      }
      lockedBatches.push({ item, batch });
    }
    await checkLinePrices(businessId, lockedBatches, nonStockItems);

    // ── Step 3: Redeem loyalty points ────────────────────────────────────────
    if (customer_uuid && redeemed_points && redeemed_points > 0) {
      await loyaltyProcessor.processPoints(
        customer_uuid,
        businessId,
        {
          points: redeemed_points,
          transaction_type: 'redeem',
          reason: `Points redeemed on sale`,
          processed_by: userId,
          history_code: uniqueRef('RDPT'),
        },
        transaction,
      );
    }

    // ── Step 4: Auto-generate sales_no ───────────────────────────────────────
    const salesNo = payload.sales_no || (await generateCode('SAL', businessId, salesRepository));

    const salesData = {
      sales_no: salesNo,
      business_id: businessId,
      branch_id: branchId,
      customer_uuid: customer_uuid || null,
      payment_method,
      gross_amount: grossAmount,
      total_discount: totalDiscount,
      total_amount: totalAmount,
      status: 'completed',
      sold_at: sold_at || new Date(),
      created_by: userId,
    };

    const itemsData = lockedBatches.map(({ item, batch }) => ({
      sales_item_code: item.sales_item_code || null,
      stock_uuid: item.stock_uuid,
      product_uuid: batch.product_uuid,
      quantity: item.quantity,
      discount_per_unit: item.discount_per_unit || 0,
      selling_price: item.selling_price,
    }));

    const nonStockItemsData = nonStockItems.map((item) => ({
      name: item.name,
      unit: item.unit || null,
      quantity: item.quantity,
      cost_per_unit: item.cost_per_unit,
      discount_per_unit: item.discount_per_unit || 0,
      selling_price: item.selling_price,
      created_by: userId,
    }));

    const sale = await salesRepository.createWithItems(
      salesData,
      itemsData,
      nonStockItemsData,
      transaction,
    );

    // ── Step 4.5: Stock level alerts (non-blocking, uses locked batch data) ──
    for (const { item, batch } of lockedBatches) {
      internalNotificationService.checkAndNotifyStockLevel(
        businessId,
        branchId,
        batch,
        item.quantity,
      );
    }

    // The quotation this bill was made from cannot be used again
    if (payload.quotation_uuid) {
      await quotationRepository.markConverted(payload.quotation_uuid, businessId, sale.uuid, transaction);
    }

    // ── Step 5: Stock movements OUT ──────────────────────────────────────────
    const totalItemsSold = allLines.reduce((sum, i) => sum + parseFloat(i.quantity), 0);

    for (const { item, batch } of lockedBatches) {
      const movCode = await generateCode('MVT', businessId, stockMovementRepository);
      await stockMovementService.recordMovement(
        businessId,
        userId,
        {
          movement_code: movCode,
          branch_id: branchId,
          product_uuid: batch.product_uuid,
          movement_type: 'sale',
          quantity: parseFloat(item.quantity),
          selling_price: parseFloat(item.selling_price),
          purchase_price: parseFloat(batch.purchase_price) || 0,
          expiry_date: batch.expiry_date || null,
          stock_uuid: item.stock_uuid,
          reference_type: 'sale',
          reference_uuid: sale.uuid,
          remarks: `Sale ${salesNo}`,
        },
        transaction,
      );
    }

    // ── Step 6: Process payment ──────────────────────────────────────────────
    await this._processPayment(
      {
        method: payment_method,
        businessId,
        branchId,
        userId,
        bank_uuid,
        customer_uuid,
        due_date,
        cheque_no,
        issued_date,
        cheque_due_date,
        amount: totalAmount,
        sale_uuid: sale.uuid,
        sales_no: salesNo,
        paid_now,
        paid_now_method,
      },
      transaction,
    );
    if (payment_method === 'credit' && Number(paid_now) > 0) {
      await salesRepository.updatePaidNow(sale.uuid, paid_now, transaction);
      if (typeof sale.setDataValue === 'function') sale.setDataValue('paid_now', paid_now);
    }

    // ── Step 7: Earn loyalty points ──────────────────────────────────────────
    if (customer_uuid) {
      const earnedPoints = salesProcessor.calculateEarnedPoints(totalAmount);
      if (earnedPoints > 0) {
        await loyaltyProcessor.processPoints(
          customer_uuid,
          businessId,
          {
            points: earnedPoints,
            transaction_type: 'earn',
            reason: `Sale ${salesNo}`,
            processed_by: userId,
            history_code: `PNT-SAL-${sale.uuid.slice(-8)}`,
          },
          transaction,
        );
      }
    }

    // ── Step 8: Create installment contracts for HP items ────────────────────
    const installmentItems = lockedBatches.filter(
      ({ item }) => item.use_installment && item.installment,
    );
    for (const { item, batch } of installmentItems) {
      await this._createInstallmentContract(
        {
          item,
          batch,
          sale,
          salesNo,
          businessId,
          branchId,
          userId,
          customer_uuid,
        },
        transaction,
      );
    }

    // ── Step 9: Analytics + notifications (best-effort — never fail the sale) ─
    try {
      await internalAnalyticsService.updateSalesAnalytics(
        businessId,
        branchId,
        sold_at || new Date(),
        {
          amount: totalAmount,
          items_count: totalItemsSold,
          payment_method,
          is_new_customer: false,
        },
      );
    } catch (analyticsErr) {
      logger.warn(
        `SalesOrchestrator: Analytics update failed (non-critical): ${analyticsErr.message}`,
      );
    }

    internalNotificationService.notifySaleCompleted(
      businessId,
      branchId,
      salesNo,
      totalAmount,
      payment_method,
    );
    // SMS receipt, only once the sale is saved
    afterCommit(transaction, () =>
      internalNotificationService.sendSaleSms(businessId, {
        customerUuid: customer_uuid,
        salesNo,
        amount: totalAmount,
        creditDue: payment_method === 'credit' ? totalAmount - Number(paid_now || 0) : 0,
      }),
    );

    logger.info(
      `SalesOrchestrator: Sale ${sale.uuid} (${salesNo}) completed. Total: ${totalAmount}`,
    );
    return sale;
  }

  /**
   * SAVE DRAFT — persists sale + items with no stock or finance side effects.
   * Replaces items if the draft already exists (re-save scenario).
   */
  async saveDraft(businessId, branchId, userId, payload, transaction) {
    if (!transaction)
      throw ApiError.internal('SalesOrchestrator requires an explicit transaction.');

    const { customer_uuid, items, non_stock_items, sold_at } = payload;

    const stockItems = Array.isArray(items) ? items : [];
    const nonStockItems = Array.isArray(non_stock_items) ? non_stock_items : [];
    const allLines = [...stockItems, ...nonStockItems];
    const { grossAmount, totalDiscount, totalAmount } = salesProcessor.computeTotals(allLines);
    const salesNo = payload.sales_no || (await generateCode('SAL', businessId, salesRepository));

    const salesData = {
      sales_no: salesNo,
      business_id: businessId,
      branch_id: branchId,
      customer_uuid: customer_uuid || null,
      payment_method: null,
      gross_amount: grossAmount,
      total_discount: totalDiscount,
      total_amount: totalAmount,
      status: 'draft',
      sold_at: sold_at || new Date(),
      created_by: userId,
    };

    const itemsData = stockItems.map((item) => ({
      sales_item_code: item.sales_item_code || null,
      stock_uuid: item.stock_uuid,
      product_uuid: item.product_uuid || null,
      quantity: item.quantity,
      discount_per_unit: item.discount_per_unit || 0,
      selling_price: item.selling_price,
    }));

    const nonStockItemsData = nonStockItems.map((item) => ({
      name: item.name,
      unit: item.unit || null,
      quantity: item.quantity,
      cost_per_unit: item.cost_per_unit,
      discount_per_unit: item.discount_per_unit || 0,
      selling_price: item.selling_price,
      created_by: userId,
    }));

    const sale = await salesRepository.createWithItems(
      salesData,
      itemsData,
      nonStockItemsData,
      transaction,
    );
    logger.info(`SalesOrchestrator: Draft ${sale.uuid} (${salesNo}) saved.`);
    return sale;
  }

  /**
   * COMPLETE DRAFT — applies the full sale flow to an existing draft.
   */
  async completeDraft(sale, businessId, branchId, userId, paymentPayload, transaction) {
    if (!transaction)
      throw ApiError.internal('SalesOrchestrator requires an explicit transaction.');

    const {
      payment_method,
      bank_uuid,
      due_date,
      cheque_no,
      issued_date,
      cheque_due_date,
      paid_now,
      paid_now_method,
    } = paymentPayload;

    const stockItems = Array.isArray(sale.items) ? sale.items : [];
    const nonStockItems = Array.isArray(sale.nonStockItems) ? sale.nonStockItems : [];
    const totalAmount = parseFloat(sale.total_amount);
    const salesNo = sale.sales_no;

    // Lock + verify stock
    const lockedBatches = [];
    for (const item of stockItems) {
      const batch = await currentStockRepository.findBatchByUuidAndLock(
        item.stock_uuid,
        transaction,
      );
      if (!batch) {
        throw ApiError.badRequest(`Stock batch not found: ${item.stock_uuid}`);
      }
      if (parseFloat(batch.available_quantity) < parseFloat(item.quantity)) {
        throw ApiError.badRequest(
          `Insufficient stock. Available: ${batch.available_quantity}, Requested: ${item.quantity}`,
        );
      }
      lockedBatches.push({ item, batch });
    }
    await checkLinePrices(businessId, lockedBatches, nonStockItems);

    // Stock movements
    const totalItemsSold = [...stockItems, ...nonStockItems].reduce(
      (sum, i) => sum + parseFloat(i.quantity),
      0,
    );
    for (const { item, batch } of lockedBatches) {
      const movCode = await generateCode('MVT', businessId, stockMovementRepository);
      await stockMovementService.recordMovement(
        businessId,
        userId,
        {
          movement_code: movCode,
          branch_id: branchId,
          product_uuid: item.product_uuid || batch.product_uuid,
          movement_type: 'sale',
          quantity: parseFloat(item.quantity),
          selling_price: parseFloat(item.selling_price),
          purchase_price: parseFloat(batch.purchase_price) || 0,
          expiry_date: batch.expiry_date || null,
          stock_uuid: item.stock_uuid,
          reference_type: 'sale',
          reference_uuid: sale.uuid,
          remarks: `Sale ${salesNo}`,
        },
        transaction,
      );
    }

    // Payment
    await this._processPayment(
      {
        method: payment_method,
        businessId,
        branchId,
        userId,
        bank_uuid,
        customer_uuid: sale.customer_uuid,
        due_date,
        cheque_no,
        issued_date,
        cheque_due_date,
        amount: totalAmount,
        sale_uuid: sale.uuid,
        sales_no: salesNo,
        paid_now,
        paid_now_method,
      },
      transaction,
    );
    if (payment_method === 'credit' && Number(paid_now) > 0) {
      await salesRepository.updatePaidNow(sale.uuid, paid_now, transaction);
      if (typeof sale.setDataValue === 'function') sale.setDataValue('paid_now', paid_now);
    }

    // Update sale status + payment_method
    await salesRepository.updateStatus(sale.uuid, 'completed', transaction);
    await salesRepository.updatePaymentMethod(sale.uuid, payment_method, transaction);

    // Loyalty earn
    if (sale.customer_uuid) {
      const earnedPoints = salesProcessor.calculateEarnedPoints(totalAmount);
      if (earnedPoints > 0) {
        await loyaltyProcessor.processPoints(
          sale.customer_uuid,
          businessId,
          {
            points: earnedPoints,
            transaction_type: 'earn',
            reason: `Sale ${salesNo}`,
            processed_by: userId,
            history_code: `PNT-SAL-${sale.uuid.slice(-8)}`,
          },
          transaction,
        );
      }
    }

    // Analytics (best-effort)
    try {
      await internalAnalyticsService.updateSalesAnalytics(businessId, branchId, new Date(), {
        amount: totalAmount,
        items_count: totalItemsSold,
        payment_method,
        is_new_customer: false,
      });
    } catch (e) {
      logger.warn(`SalesOrchestrator: Analytics update failed (non-critical): ${e.message}`);
    }

    afterCommit(transaction, () =>
      internalNotificationService.sendSaleSms(businessId, {
        customerUuid: sale.customer_uuid,
        salesNo,
        amount: totalAmount,
        creditDue: payment_method === 'credit' ? totalAmount - Number(paid_now || 0) : 0,
      }),
    );

    logger.info(`SalesOrchestrator: Draft ${sale.uuid} completed.`);
    return sale;
  }

  /**
   * EXECUTE RETURN — immediately reverses a completed sale (full or partial).
   *
   * Flow:
   *   1. Lock + validate the parent sale
   *   2. Validate return quantities against original sale (considering prior returns)
   *   3. Generate return code + persist SalesReturn + SalesReturnItems
   *   4. Stock movement IN (returned items go back on the shelf)
   *   5. Process refund (cash out / bank debit / credit note)
   *   6. Update sale status → 'returned' or 'partially_returned'
   *   7. Analytics (best-effort)
   */
  async executeReturn(saleUuid, businessId, branchId, userId, payload, transaction) {
    if (!transaction)
      throw ApiError.internal('SalesOrchestrator requires an explicit transaction.');

    const {
      items: returnItems,
      non_stock_items: nonStockReturnItems,
      refund_method,
      bank_uuid,
      notes,
    } = payload;
    const stockReturnItems = Array.isArray(returnItems) ? returnItems : [];
    const manualReturnItems = Array.isArray(nonStockReturnItems) ? nonStockReturnItems : [];

    // ── Step 1: Lock + validate sale status ─────────────────────────────────
    const sale = await salesRepository.findByUuidAndBusinessLock(saleUuid, businessId, transaction);
    if (!sale) throw ApiError.notFound('Sale not found.');
    if (!['completed', 'partially_returned'].includes(sale.status)) {
      throw ApiError.badRequest(
        `Cannot return a ${sale.status} sale. Only completed or partially_returned sales can be returned.`,
      );
    }

    // ── Step 2: Build original item map and resolve already-returned qty ────
    const saleItemsMap = {};
    for (const saleItem of sale.items) {
      saleItemsMap[saleItem.stock_uuid] = saleItem;
    }
    const saleNonStockItemsMap = {};
    for (const nsi of sale.nonStockItems || []) {
      saleNonStockItemsMap[nsi.uuid] = nsi;
    }

    const previousReturns = await returnRepository.findBySaleId(saleUuid, transaction);
    const previousReturnedQtyMap = {};
    for (const prev of previousReturns) {
      for (const item of prev.returnItems || []) {
        if (item.stock_uuid) {
          previousReturnedQtyMap[`stock:${item.stock_uuid}`] =
            (previousReturnedQtyMap[`stock:${item.stock_uuid}`] || 0) + parseFloat(item.quantity);
        } else if (item.product_id) {
          // For non-stock returns we store non_stock_sale_item_uuid in product_id
          previousReturnedQtyMap[`non_stock:${item.product_id}`] =
            (previousReturnedQtyMap[`non_stock:${item.product_id}`] || 0) +
            parseFloat(item.quantity);
        }
      }
    }

    let totalReturnAmount = 0;
    for (const ri of stockReturnItems) {
      const originalItem = saleItemsMap[ri.stock_uuid];
      if (!originalItem) {
        throw ApiError.badRequest(
          `Item with stock_uuid ${ri.stock_uuid} not found in the original sale.`,
        );
      }
      const originalQty = parseFloat(originalItem.quantity);
      const alreadyReturned = previousReturnedQtyMap[`stock:${ri.stock_uuid}`] || 0;
      const returnable = originalQty - alreadyReturned;

      if (parseFloat(ri.quantity) > returnable) {
        throw ApiError.badRequest(
          `Cannot return ${ri.quantity} unit(s) for this item — only ${returnable} unit(s) remain returnable.`,
        );
      }

      const effectiveUnitPrice =
        parseFloat(originalItem.selling_price) - parseFloat(originalItem.discount_per_unit || 0);
      totalReturnAmount += parseFloat(ri.quantity) * effectiveUnitPrice;
    }

    for (const ri of manualReturnItems) {
      const originalItem = saleNonStockItemsMap[ri.non_stock_sale_item_uuid];
      if (!originalItem) {
        throw ApiError.badRequest(
          `Non-stock item ${ri.non_stock_sale_item_uuid} not found in the original sale.`,
        );
      }
      const originalQty = parseFloat(originalItem.quantity);
      const alreadyReturned =
        previousReturnedQtyMap[`non_stock:${ri.non_stock_sale_item_uuid}`] || 0;
      const returnable = originalQty - alreadyReturned;
      if (parseFloat(ri.quantity) > returnable) {
        throw ApiError.badRequest(
          `Cannot return ${ri.quantity} unit(s) for this item — only ${returnable} unit(s) remain returnable.`,
        );
      }

      const effectiveUnitPrice =
        parseFloat(originalItem.selling_price) - parseFloat(originalItem.discount_per_unit || 0);
      totalReturnAmount += parseFloat(ri.quantity) * effectiveUnitPrice;
    }

    // ── Step 3: Generate code + persist return record ────────────────────────
    const returnCode = await generateCode('RTN', businessId, returnRepository);

    const returnData = {
      sales_return_code: returnCode,
      sales_id: saleUuid,
      business_id: businessId,
      branch_id: branchId,
      customer_id: sale.customer_uuid || null,
      return_date: new Date(),
      total_return_amount: totalReturnAmount,
      // the API says 'bank'; the sales_returns enum calls it 'bank_transfer'
      refund_method: refund_method === 'bank' ? 'bank_transfer' : refund_method,
      refund_status: 'processed',
      approval_status: 'approved',
      notes: notes || null,
      created_by: userId,
    };

    const returnItemsData = stockReturnItems.map((ri) => {
      const originalItem = saleItemsMap[ri.stock_uuid];
      const effectiveUnitPrice =
        parseFloat(originalItem.selling_price) - parseFloat(originalItem.discount_per_unit || 0);
      return {
        stock_uuid: ri.stock_uuid,
        product_uuid: originalItem.product_uuid || null,
        product_id: originalItem.product_uuid || null,
        quantity: ri.quantity,
        unit_price: effectiveUnitPrice,
        return_reason: ri.return_reason,
        condition_status: ri.condition_status,
        created_by: userId,
      };
    });

    for (const ri of manualReturnItems) {
      const originalItem = saleNonStockItemsMap[ri.non_stock_sale_item_uuid];
      const effectiveUnitPrice =
        parseFloat(originalItem.selling_price) - parseFloat(originalItem.discount_per_unit || 0);
      returnItemsData.push({
        stock_uuid: null,
        product_uuid: null,
        product_id: ri.non_stock_sale_item_uuid,
        quantity: ri.quantity,
        unit_price: effectiveUnitPrice,
        return_reason: ri.return_reason,
        condition_status: ri.condition_status,
        created_by: userId,
      });
    }

    const salesReturn = await returnRepository.createWithItems(
      returnData,
      returnItemsData,
      transaction,
    );

    // ── Step 4: Stock movements IN (items back on shelf) ────────────────────
    for (const ri of stockReturnItems) {
      const originalItem = saleItemsMap[ri.stock_uuid];
      const movCode = await generateCode('MVT', businessId, stockMovementRepository);

      await stockMovementService.recordMovement(
        businessId,
        userId,
        {
          movement_code: movCode,
          branch_id: branchId,
          product_uuid: originalItem.product_uuid,
          movement_type: 'adjustment',
          movement_direction: 'in',
          quantity: parseFloat(ri.quantity),
          selling_price: parseFloat(originalItem.selling_price),
          purchase_price: 0,
          stock_uuid: ri.stock_uuid,
          reference_type: 'sales_return',
          reference_uuid: salesReturn.uuid,
          remarks: `Return of Sale ${sale.sales_no} — ${ri.condition_status}`,
        },
        transaction,
      );
    }

    // ── Step 5: Process refund ───────────────────────────────────────────────
    const refundCode = uniqueRef('RFND');

    switch (refund_method) {
      case 'cash': {
        await cashProcessor.processCashTransaction(
          businessId,
          {
            transaction_code: refundCode,
            transaction_type: 'out',
            amount: totalReturnAmount,
            branch_id: branchId,
            connected_party_type: sale.customer_uuid ? 'customer' : null,
            connected_party_uuid: sale.customer_uuid || null,
            reason: `Refund for Return ${returnCode}`,
            created_by: userId,
          },
          transaction,
        );
        break;
      }
      case 'bank': {
        if (!bank_uuid) throw ApiError.badRequest('bank_uuid is required for bank refund.');
        await bankProcessor.processTransaction(
          bank_uuid,
          businessId,
          {
            transaction_code: refundCode,
            transaction_type: 'debit',
            amount: totalReturnAmount,
            reference_type: 'sales_return',
            reference_uuid: salesReturn.uuid,
            reason: `Refund for Return ${returnCode}`,
            created_by: userId,
          },
          transaction,
        );
        break;
      }
      case 'credit_note': {
        if (!sale.customer_uuid)
          throw ApiError.badRequest('A customer is required for credit note refunds.');
        const creditCode = await generateCode('CRD', businessId, creditRepository);
        await creditRepository.create(
          {
            credit_code: creditCode,
            business_id: businessId,
            branch_id: branchId,
            credit_type: 'payable',
            amount: totalReturnAmount,
            connected_party_type: 'customer',
            connected_party_uuid: sale.customer_uuid,
            start_date: new Date(),
            // credits.due_date is NOT NULL; a store credit note is valid for one year
            due_date: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
            status: 'active',
            created_by: userId,
          },
          transaction,
        );
        break;
      }
      default:
        throw ApiError.badRequest(`Unsupported refund method: ${refund_method}`);
    }

    // ── Step 6: Update sale status ───────────────────────────────────────────
    const totalOriginalQty = [...(sale.items || []), ...(sale.nonStockItems || [])].reduce(
      (sum, i) => sum + parseFloat(i.quantity),
      0,
    );
    const totalNewlyReturned = [...stockReturnItems, ...manualReturnItems].reduce(
      (sum, r) => sum + parseFloat(r.quantity),
      0,
    );
    const totalPreviouslyReturned = Object.values(previousReturnedQtyMap).reduce(
      (a, b) => a + b,
      0,
    );
    const totalReturned = totalNewlyReturned + totalPreviouslyReturned;
    const newStatus = totalReturned >= totalOriginalQty ? 'returned' : 'partially_returned';

    await salesRepository.updateStatus(saleUuid, newStatus, transaction);

    // ── Step 7: Analytics (best-effort) ─────────────────────────────────────
    try {
      await internalAnalyticsService.updateSalesAnalytics(businessId, branchId, new Date(), {
        amount: -Math.abs(totalReturnAmount),
        items_count: -Math.abs(totalNewlyReturned),
        payment_method: refund_method,
      });
    } catch (e) {
      logger.warn(`Return analytics update failed (non-critical): ${e.message}`);
    }

    logger.info(
      `SalesOrchestrator: Return ${returnCode} processed. Refunded: ${totalReturnAmount}. Sale → ${newStatus}`,
    );
    return salesReturn;
  }

  /**
   * EXECUTE RETURN APPROVAL — reverses all side effects of the original sale.
   */
  async executeReturnApproval(returnUuid, transaction) {
    if (!transaction)
      throw ApiError.internal('SalesOrchestrator requires an explicit transaction.');

    const salesReturn = await returnRepository.findByUuidLock(returnUuid, transaction);
    if (!salesReturn) throw ApiError.notFound('Sales return record not found.');
    if (salesReturn.approval_status === 'approved')
      throw ApiError.badRequest('Return already approved.');
    if (salesReturn.approval_status === 'rejected')
      throw ApiError.badRequest('Cannot approve a rejected return.');

    const parentSale = await returnRepository.findParentSaleByReturnUuid(returnUuid, transaction);
    if (!parentSale) throw ApiError.notFound('Parent sale not found.');
    if (parentSale.status === 'cancelled')
      throw ApiError.badRequest('Cannot return a cancelled sale.');

    const stockReturnItems = (salesReturn.items || []).filter((i) => i.stock_uuid);
    salesProcessor.validateReturnQuantities(stockReturnItems, parentSale.items);

    let totalReturnAmount = 0;
    const totalReturnedItems = (salesReturn.items || []).reduce(
      (sum, i) => sum + parseFloat(i.quantity),
      0,
    );

    for (const item of salesReturn.items || []) {
      const qty = parseFloat(item.quantity);
      const price = parseFloat(item.unit_price);
      totalReturnAmount += qty * price;

      // Non-stock returns must not create stock movements.
      if (!item.stock_uuid) continue;

      const movCode = await generateCode('MVT', parentSale.business_id, stockMovementRepository);
      await stockMovementService.recordMovement(
        parentSale.business_id,
        null,
        {
          movement_code: movCode,
          branch_id: parentSale.branch_id,
          product_uuid: item.product_id,
          movement_type: 'adjustment',
          movement_direction: 'in',
          quantity: qty,
          reference_type: 'sales_return',
          reference_uuid: returnUuid,
          remarks: `Return for Sale ${parentSale.sales_no}`,
        },
        transaction,
      );
    }

    // Refund via cash (simplified)
    await cashProcessor.processCashTransaction(
      parentSale.business_id,
      {
        transaction_code: uniqueRef('RFND'),
        transaction_type: 'out',
        amount: totalReturnAmount,
        branch_id: parentSale.branch_id,
        connected_party_type: 'customer',
        connected_party_uuid: salesReturn.customer_id || null,
        reason: `Refund for Return ${returnUuid}`,
        created_by: null,
      },
      transaction,
    );

    try {
      await internalAnalyticsService.updateSalesAnalytics(
        parentSale.business_id,
        parentSale.branch_id,
        salesReturn.return_date || new Date(),
        {
          amount: -Math.abs(totalReturnAmount),
          items_count: -Math.abs(totalReturnedItems),
          payment_method: 'cash',
        },
      );
    } catch (e) {
      logger.warn(`Return analytics update failed: ${e.message}`);
    }

    await returnRepository.updateApprovalStatus(returnUuid, 'approved', 'processed', transaction);
    const remainingAmount = parseFloat(parentSale.total_amount) - totalReturnAmount;
    const newSaleStatus = remainingAmount <= 0 ? 'returned' : 'partially_returned';
    await salesRepository.updateStatus(parentSale.uuid, newSaleStatus, transaction);

    internalNotificationService.notifyReturnApproved(
      parentSale.business_id,
      parentSale.branch_id,
      totalReturnAmount,
    );

    logger.info(`SalesOrchestrator: Return ${returnUuid} approved. Refunded: ${totalReturnAmount}`);
    return true;
  }

  // ── Private: Installment Contract Builder ────────────────────────────────────

  async _createInstallmentContract(opts, transaction) {
    const { item, batch, sale, salesNo, businessId, branchId, userId, customer_uuid } = opts;
    const hp = item.installment;

    const fullPrice = parseFloat(hp.full_selling_price);
    const downPayment = parseFloat(hp.down_payment);
    const principal = fullPrice - downPayment;
    const months = parseInt(hp.period_months);

    let rate = parseFloat(hp.interest_rate) || 0;
    let emi = parseFloat(hp.monthly_payment) || 0;

    if (emi > 0 && rate === 0) {
      rate = calculateImpliedRate(principal, months, emi);
    } else {
      emi = calculateMonthlyPayment(principal, rate, months);
    }

    const totalPayable = calculateTotalPayable(downPayment, emi, months);
    const contractCode = await generateCode('HP', businessId, installmentContractRepository);
    // The contract starts on the sale date (sold_at can be in the past), not today.
    const startedAt = sale.sold_at ? new Date(sale.sold_at) : new Date();

    const contract = await installmentContractRepository.create(
      {
        contract_code: contractCode,
        business_id: businessId,
        branch_id: branchId,
        sale_uuid: sale.uuid,
        customer_uuid: customer_uuid || null,
        plan_uuid: hp.plan_uuid || null,
        product_uuid: batch.product_uuid,
        stock_uuid: item.stock_uuid,
        selling_price: fullPrice,
        down_payment: downPayment,
        remaining_balance: principal,
        period_months: months,
        interest_rate: rate,
        monthly_payment: emi,
        total_payable: totalPayable,
        paid_installments: 0,
        status: 'active',
        started_at: startedAt,
        created_by: userId,
      },
      transaction,
    );

    const schedule = buildSchedule(contract.uuid, businessId, emi, months, startedAt);
    await installmentPaymentRepository.bulkCreate(schedule, transaction);

    internalNotificationService.notifyInstallmentCreated(
      businessId,
      branchId,
      contractCode,
      months,
      emi,
    );

    logger.info(
      `SalesOrchestrator: HP Contract ${contractCode} created. ${months} installments of ${emi}. Total payable: ${totalPayable}`,
    );
    return contract;
  }

  // ── Private: Payment Router ──────────────────────────────────────────────────

  async _processPayment(opts, transaction) {
    const {
      method,
      businessId,
      branchId,
      userId,
      bank_uuid,
      customer_uuid,
      due_date,
      cheque_no,
      issued_date,
      cheque_due_date,
      amount,
      sale_uuid,
      sales_no,
      paid_now,
      paid_now_method,
    } = opts;

    const txCode = uniqueRef('SAL');

    switch (method) {
      case 'cash': {
        await cashProcessor.processCashTransaction(
          businessId,
          {
            transaction_code: txCode,
            transaction_type: 'in',
            amount,
            branch_id: branchId,
            connected_party_type: customer_uuid ? 'customer' : null,
            connected_party_uuid: customer_uuid || null,
            reason: `Sale ${sales_no}`,
            created_by: userId,
          },
          transaction,
        );
        break;
      }

      case 'bank': {
        if (!bank_uuid) throw ApiError.badRequest('bank_uuid is required for bank payment.');
        await bankProcessor.processTransaction(
          bank_uuid,
          businessId,
          {
            transaction_code: txCode,
            transaction_type: 'credit',
            amount,
            reference_type: 'sale',
            reference_uuid: sale_uuid,
            reason: `Sale ${sales_no}`,
            created_by: userId,
          },
          transaction,
        );
        break;
      }

      case 'credit': {
        if (!customer_uuid)
          throw ApiError.badRequest('customer_uuid is required for credit sales.');
        if (!due_date) throw ApiError.badRequest('due_date is required for credit sales.');
        const creditCode = await generateCode('CRD', businessId, creditRepository);
        const credit = await creditRepository.create(
          {
            credit_code: creditCode,
            business_id: businessId,
            branch_id: branchId,
            credit_type: 'receivable',
            amount,
            connected_party_type: 'customer',
            connected_party_uuid: customer_uuid,
            start_date: new Date(),
            due_date,
            status: 'active',
            created_by: userId,
          },
          transaction,
        );
        // part paid at the counter: the first payment on the credit
        await creditService.payOnOpen(
          credit,
          businessId,
          userId,
          { amount: paid_now, method: paid_now_method, bank_uuid, ref: sales_no },
          transaction,
        );
        internalNotificationService.notifyCreditCreated(
          businessId,
          branchId,
          creditCode,
          amount,
          due_date,
        );
        break;
      }

      case 'cheque': {
        if (!cheque_no) throw ApiError.badRequest('cheque_no is required for cheque payment.');
        if (!bank_uuid) throw ApiError.badRequest('bank_uuid is required for cheque payment.');
        await chequeRepository.create(
          {
            cheque_no,
            bank_uuid,
            business_id: businessId,
            branch_id: branchId,
            amount,
            transaction_type: 'in',
            issued_date: issued_date || new Date(),
            due_date: cheque_due_date || null,
            status: 'issued',
            reason: `Sale ${sales_no}`,
            created_by: userId,
          },
          transaction,
        );
        break;
      }

      default:
        throw ApiError.badRequest(`Unsupported payment method: ${method}`);
    }
  }
}

module.exports = new SalesOrchestrator();
