const purchaseRepository = require('../repositories/purchase.repository');
const returnRepository = require('../repositories/return.repository');
const ApiError = require('../../../utils/ApiError');

class PurchaseProcessor {
  /**
   * Validates if a purchase can be safely stepped towards an executed `received` state locally.
   * Returns the locked record back up to the Orchestrator for processing.
   */
  async precheckReceive(uuid, businessId, transaction) {
    if (!transaction) throw ApiError.internal('Processor requires a transaction lock context.');

    const purchase = await purchaseRepository.findByUuidLock(uuid, businessId, transaction);
    if (!purchase) throw ApiError.notFound('Purchase record missing.');

    if (purchase.status === 'received') {
      throw ApiError.badRequest('This Purchase order is already marked as completely received.');
    }
    if (purchase.status === 'cancelled') {
      throw ApiError.badRequest('Cannot receive stock from a cancelled purchase natively.');
    }

    return purchase;
  }

  /**
   * Safe termination boundary ensuring we don't dump received goods mathematically
   */
  async attemptCancel(uuid, businessId, transaction) {
    const purchase = await purchaseRepository.findByUuidLock(uuid, businessId, transaction);
    if (!purchase) throw ApiError.notFound('Purchase not found.');

    if (
      purchase.status === 'received' ||
      purchase.status === 'partially_returned' ||
      purchase.status === 'returned'
    ) {
      throw ApiError.badRequest(
        `Cannot cancel a purchase sitting in ${purchase.status}. Execute a standard PurchaseReturn payload instead.`,
      );
    }

    await purchaseRepository.updateStatus(uuid, 'cancelled', transaction);
    return true;
  }

  /**
   * Safe mapping validating Approval logic flows locally over Return blocks
   */
  async precheckReturnApprove(returnUuid, businessId, transaction) {
    if (!transaction) throw ApiError.internal('Processor requires a transaction lock context.');

    // Return Models don't have business_id natively attached! We cross reference from Purchase
    const purchaseReturn = await returnRepository.findByUuidLock(returnUuid, transaction);
    if (!purchaseReturn) throw ApiError.notFound('Return record missing.');

    if (purchaseReturn.approval_status === 'approved') {
      throw ApiError.badRequest(
        'Return already fully approved mapping stock deduplications previously.',
      );
    }
    if (purchaseReturn.approval_status === 'rejected') {
      throw ApiError.badRequest('Cannot approve an explicitly rejected vendor return.');
    }

    // Natively validates that original purchase matches limits
    const originalPurchase = await purchaseRepository.findByUuidLock(
      purchaseReturn.purchase_id,
      businessId,
      transaction,
    );
    if (
      !originalPurchase ||
      (originalPurchase.status !== 'received' && originalPurchase.status !== 'partially_returned')
    ) {
      throw ApiError.badRequest(
        'Returns can only securely extract from formally Received stock aggregates.',
      );
    }

    return { purchaseReturn, originalPurchase };
  }
}

module.exports = new PurchaseProcessor();
