const purchaseProcessor = require('../processors/purchase.processor');
const purchaseRepository = require('../repositories/purchase.repository');
const returnRepository = require('../repositories/return.repository');
const internalAnalyticsService = require('../../analytics/services/internal.service');
const internalNotificationService = require('../../notifications/services/internal.notification.service');
const stockProcessor = require('../../inventory/processors/stock.processor');
const stockMovementRepository = require('../../inventory/repositories/stockMovement.repository');
const { generateCode } = require('../../../utils/codeGenerator');
const logger = require('../../../globals/logger');
const ApiError = require('../../../utils/ApiError');

class PurchaseOrchestrator {
  async executeReceive(uuid, businessId, transaction) {
    if (!transaction)
      throw ApiError.internal('Orchestrator mandates transaction locks explicitly.');

    const purchase = await purchaseProcessor.precheckReceive(uuid, businessId, transaction);

    if (!purchase.items || purchase.items.length === 0) {
      throw ApiError.badRequest('Cannot receive a purchase with zero items.');
    }

    let calculatedTotalExpense = 0;

    for (const item of purchase.items) {
      const quantity = parseFloat(item.quantity) || 0;
      const price = parseFloat(item.purchase_price) || 0;
      const sellingPrice = parseFloat(item.selling_price) || 0;
      const minPrice = parseFloat(item.min_price) || 0;
      const lastPrice = parseFloat(item.last_price) || 0;
      const expiryDate = item.expiry_date || null;

      if (quantity <= 0) continue;

      calculatedTotalExpense += quantity * price;

      // Create stock movement record
      const movCode = await generateCode('MVT', businessId, stockMovementRepository);

      await stockMovementRepository.create(
        {
          movement_code: movCode,
          business_id: businessId,
          branch_id: purchase.branch_id,
          product_uuid: item.stock_uuid,
          movement_type: 'purchase',
          movement_direction: 'in',
          quantity,
          reference_type: 'purchase',
          reference_uuid: purchase.uuid,
          remarks: `Purchase ${purchase.purchase_no}`,
          created_by: purchase.created_by,
        },
        transaction,
      );

      // Update current stock via real processor
      await stockProcessor.process(
        {
          business_id: businessId,
          branch_id: purchase.branch_id,
          product_uuid: item.stock_uuid,
          purchase_price: price,
          expiry_date: expiryDate,
        },
        {
          direction: 'in',
          quantity,
          selling_price: sellingPrice,
          min_price: minPrice,
          last_price: lastPrice,
        },
        transaction,
      );
    }

    await internalAnalyticsService.updatePaymentAnalytics(
      businessId,
      purchase.branch_id,
      purchase.purchased_at || new Date(),
      { expense_amount: calculatedTotalExpense },
    );

    await purchaseRepository.updateStatus(uuid, 'received', transaction);

    internalNotificationService.notifyPurchaseReceived(
      businessId,
      purchase.branch_id,
      purchase.purchase_no,
      calculatedTotalExpense,
      purchase.items.length,
    );

    logger.info(
      `Purchase ${uuid} received. ${purchase.items.length} stock movements created. Total expense: ${calculatedTotalExpense}`,
    );
    return purchase;
  }

  async executeReturnApproval(returnUuid, businessId, transaction) {
    if (!transaction)
      throw ApiError.internal('Orchestrator mandates transaction locks explicitly.');

    const { purchaseReturn, originalPurchase } = await purchaseProcessor.precheckReturnApprove(
      returnUuid,
      businessId,
      transaction,
    );

    if (!purchaseReturn.items || purchaseReturn.items.length === 0) {
      throw ApiError.badRequest('Cannot approve an empty return.');
    }

    let returnSubtractionTotal = 0;

    for (const item of purchaseReturn.items) {
      const qty = parseFloat(item.quantity);
      const cost = parseFloat(item.unit_cost);

      returnSubtractionTotal += qty * cost;

      const movCode = await generateCode(
        'MVT',
        originalPurchase.business_id,
        stockMovementRepository,
      );

      await stockMovementRepository.create(
        {
          movement_code: movCode,
          business_id: originalPurchase.business_id,
          branch_id: originalPurchase.branch_id,
          product_uuid: item.product_id,
          movement_type: 'purchase',
          movement_direction: 'out',
          quantity: qty,
          reference_type: 'purchase_return',
          reference_uuid: returnUuid,
          remarks: `Purchase Return`,
        },
        transaction,
      );

      await stockProcessor.process(
        {
          business_id: originalPurchase.business_id,
          branch_id: originalPurchase.branch_id,
          product_uuid: item.product_id,
          purchase_price: cost,
          expiry_date: null,
        },
        { direction: 'out', quantity: qty },
        transaction,
      );
    }

    await internalAnalyticsService.updatePaymentAnalytics(
      originalPurchase.business_id,
      originalPurchase.branch_id,
      purchaseReturn.return_date || new Date(),
      { expense_amount: -Math.abs(returnSubtractionTotal) },
    );

    const targetState = originalPurchase.status === 'returned' ? 'returned' : 'partially_returned';
    await purchaseRepository.updateStatus(originalPurchase.uuid, targetState, transaction);
    await returnRepository.updateStatus(returnUuid, 'approved', transaction);

    logger.info(`Return ${returnUuid} approved. Reversed ${returnSubtractionTotal} from stock.`);
    return true;
  }
}

module.exports = new PurchaseOrchestrator();
