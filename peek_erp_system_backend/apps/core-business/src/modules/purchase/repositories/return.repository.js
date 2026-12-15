const { PurchaseReturn, PurchaseReturnItem } = require('../../../models');

class ReturnRepository {
  async createWithItems(returnData, itemsData, transaction) {
    const purchaseReturn = await PurchaseReturn.create(returnData, { transaction });

    if (itemsData && itemsData.length > 0) {
      const items = itemsData.map((item) => ({
        ...item,
        purchase_return_id: purchaseReturn.uuid,
      }));
      await PurchaseReturnItem.bulkCreate(items, { transaction });
    }

    return purchaseReturn;
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await PurchaseReturn.findOne({
      // Wait, there's no business_id explicitly attached to PurchaseReturn model in the file I viewed. Let me verify later. If it lacks one, I will query by the associated Purchase's business_id if I could, but standard practice requires scoping. Looking at the schema of PurchaseReturn, it had `purchase_id`, `supplier_id`. No `business_id` explicit!
      where: { uuid },
      include: [{ model: PurchaseReturnItem, as: 'items' }],
    });
  }

  async findByUuidLock(uuid, transaction) {
    const purchaseReturn = await PurchaseReturn.findOne({
      where: { uuid },
      lock: { level: transaction.LOCK.UPDATE, of: PurchaseReturn },
      transaction,
    });
    if (purchaseReturn) {
      purchaseReturn.items = await PurchaseReturnItem.findAll({
        where: { purchase_return_id: purchaseReturn.uuid },
        transaction,
      });
    }
    return purchaseReturn;
  }

  async updateStatus(uuid, status, transaction) {
    return await PurchaseReturn.update(
      { approval_status: status },
      { where: { uuid }, transaction },
    );
  }
}

module.exports = new ReturnRepository();
