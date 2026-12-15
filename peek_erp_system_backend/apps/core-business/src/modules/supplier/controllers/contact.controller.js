const contactService = require('../services/contact.service');
const ApiResponse = require('../../../utils/ApiResponse');
const supplierValidator = require('../validators/supplier.validator');
const ApiError = require('../../../utils/ApiError');

class ContactController {
  async create(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { supplier_uuid } = req.params;

      const { error, value } = supplierValidator.createContactSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const contact = await contactService.addContact(supplier_uuid, business_id, user_uuid, value);
      return ApiResponse.created(res, 'Contact appended successfully', contact);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;
      const { supplier_uuid } = req.params;

      const result = await contactService.listContactsBySupplier(supplier_uuid, business_id);
      return ApiResponse.success(res, 'Contacts retrieved successfully', result);
    } catch (err) {
      next(err);
    }
  }

  async update(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params; // Contact ID

      const { error, value } = supplierValidator.updateContactSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      await contactService.updateContact(id, business_id, value);
      return ApiResponse.success(res, `Contact configurations updated successfully`);
    } catch (err) {
      next(err);
    }
  }

  async delete(req, res, next) {
    try {
      const { business_id } = req.user;
      const { id } = req.params; // Contact UUID

      await contactService.deleteContact(id, business_id);
      return ApiResponse.success(res, `Contact soft deleted accurately`);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ContactController();
