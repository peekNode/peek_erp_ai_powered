const { SupplierContact } = require('../../../models');

class ContactRepository {
  async create(payload, transaction) {
    return await SupplierContact.create(payload, { transaction });
  }

  async findByUuidAndBusiness(uuid, businessId) {
    return await SupplierContact.findOne({
      where: { uuid, business_id: businessId },
    });
  }

  async update(uuid, payload, transaction) {
    return await SupplierContact.update(payload, {
      where: { uuid },
      transaction,
    });
  }

  async delete(uuid, transaction) {
    // Model relies on paranoid: true mapping
    return await SupplierContact.destroy({
      where: { uuid },
      transaction,
    });
  }

  async findAllBySupplier(supplierUuid, businessId) {
    return await SupplierContact.findAll({
      where: { supplier_uuid: supplierUuid, business_id: businessId },
    });
  }
}

module.exports = new ContactRepository();
