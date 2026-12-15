const {
  SalesReturn,
  SalesReturnItem,
  Sales,
  SalesItem,
  NonStockSaleItem,
} = require('../../../models');

class ReturnRepository {
  // ── Code-generator support ────────────────────────────────────────────────

  async countAllForBusiness(businessId) {
    return await SalesReturn.count({
      where: { business_id: businessId },
      paranoid: false,
    });
  }

  async findByBusinessAndCode(businessId, code) {
    return await SalesReturn.findOne({
      where: { business_id: businessId, sales_return_code: code },
      paranoid: false,
    });
  }

  // ── CRUD ─────────────────────────────────────────────────────────────────

  async createWithItems(returnData, itemsData, transaction) {
    const salesReturn = await SalesReturn.create(returnData, { transaction });

    if (itemsData && itemsData.length > 0) {
      const items = itemsData.map((item) => ({
        ...item,
        sales_return_id: salesReturn.uuid,
      }));
      await SalesReturnItem.bulkCreate(items, { transaction });
    }

    return salesReturn;
  }

  async findByUuid(uuid) {
    return await SalesReturn.findOne({
      where: { uuid },
      include: [{ model: SalesReturnItem, as: 'returnItems' }],
    });
  }

  async findByUuidLock(uuid, transaction) {
    const salesReturn = await SalesReturn.findOne({
      where: { uuid },
      lock: { level: transaction.LOCK.UPDATE, of: SalesReturn },
      transaction,
    });
    if (salesReturn) {
      salesReturn.items = await SalesReturnItem.findAll({
        where: { sales_return_id: salesReturn.uuid },
        transaction,
      });
    }
    return salesReturn;
  }

  /** All returns (with items) for a given sale — used to compute already-returned quantities. */
  async findBySaleId(saleUuid, transaction) {
    return await SalesReturn.findAll({
      where: { sales_id: saleUuid },
      include: [{ model: SalesReturnItem, as: 'returnItems' }],
      transaction: transaction || undefined,
    });
  }

  /**
   * Pull the parent Sale with its items using the sales_id on the return.
   * Used within the approval orchestration to validate return quantities and get business context.
   */
  async findParentSaleByReturnUuid(returnUuid, transaction) {
    const salesReturn = await SalesReturn.findOne({
      where: { uuid: returnUuid },
      transaction,
    });
    if (!salesReturn) return null;

    const sale = await Sales.findOne({
      where: { uuid: salesReturn.sales_id },
      lock: transaction ? { level: transaction.LOCK.UPDATE, of: Sales } : undefined,
      transaction,
    });
    if (sale) {
      sale.items = await SalesItem.findAll({
        where: { sales_uuid: sale.uuid },
        transaction,
      });
      sale.nonStockItems = await NonStockSaleItem.findAll({
        where: { sales_uuid: sale.uuid },
        transaction,
        paranoid: false,
      });
    }
    return sale;
  }

  async updateApprovalStatus(uuid, approval_status, refund_status, transaction) {
    return await SalesReturn.update(
      { approval_status, refund_status },
      { where: { uuid }, transaction },
    );
  }
}

module.exports = new ReturnRepository();
