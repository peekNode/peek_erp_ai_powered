const { InstallmentReceipt } = require('../../../models');

class InstallmentReceiptRepository {
  async create(payload, transaction) {
    return await InstallmentReceipt.create(payload, { transaction });
  }

  async findByContract(contractUuid, businessId) {
    return await InstallmentReceipt.findAll({
      where: { contract_uuid: contractUuid, business_id: businessId },
      order: [['received_at', 'DESC']],
    });
  }

  async countAllForBusiness(businessId) {
    return await InstallmentReceipt.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, code) {
    return await InstallmentReceipt.findOne({
      where: { business_id: businessId, receipt_code: code },
    });
  }
}

module.exports = new InstallmentReceiptRepository();
