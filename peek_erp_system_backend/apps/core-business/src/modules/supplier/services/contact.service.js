const contactRepository = require('../repositories/contact.repository');
const supplierRepository = require('../repositories/supplier.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class ContactService {
  async addContact(supplierUuid, businessId, userId, payload) {
    // 1. Validate parent existence
    const supplier = await supplierRepository.findByUuidAndBusiness(supplierUuid, businessId);
    if (!supplier) throw ApiError.notFound('Parent Supplier not found.');

    const data = {
      ...payload,
      supplier_uuid: supplierUuid,
      business_id: businessId,
      created_by: userId,
    };

    const contact = await contactRepository.create(data, null);
    logger.info(`Contact ${contact.contact_code} created for Supplier ${supplierUuid}`);
    return contact;
  }

  async getContact(uuid, businessId) {
    const contact = await contactRepository.findByUuidAndBusiness(uuid, businessId);
    if (!contact) {
      throw ApiError.notFound('Contact not found.');
    }
    return contact;
  }

  async updateContact(uuid, businessId, payload) {
    await this.getContact(uuid, businessId); // verify jurisdiction

    await contactRepository.update(uuid, payload, null);
    logger.info(`Contact ${uuid} updated.`);
    return true;
  }

  async deleteContact(uuid, businessId) {
    await this.getContact(uuid, businessId); // verified it exists
    await contactRepository.delete(uuid, null);
    logger.info(`Contact ${uuid} soft deleted successfully.`);
    return true;
  }

  async listContactsBySupplier(supplierUuid, businessId) {
    // Verifying parent
    const supplier = await supplierRepository.findByUuidAndBusiness(supplierUuid, businessId);
    if (!supplier) throw ApiError.notFound('Supplier not found.');

    return await contactRepository.findAllBySupplier(supplierUuid, businessId);
  }
}

module.exports = new ContactService();
