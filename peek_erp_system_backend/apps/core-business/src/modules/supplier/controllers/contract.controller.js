const contractService = require('../services/contract.service');
const ApiResponse = require('../../../utils/ApiResponse');
const supplierValidator = require('../validators/supplier.validator');
const ApiError = require('../../../utils/ApiError');

class ContractController {
  async init(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { supplier_uuid } = req.params;

      const { error, value } = supplierValidator.contractPayloadSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const contract = await contractService.initContract(
        supplier_uuid,
        business_id,
        user_uuid,
        value,
      );
      return ApiResponse.created(res, 'Contract Initial Version 1 established', contract);
    } catch (err) {
      next(err);
    }
  }

  async upgrade(req, res, next) {
    try {
      const { user_uuid, business_id } = req.user;
      const { supplier_uuid } = req.params;

      const { error, value } = supplierValidator.contractPayloadSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const nextVersion = await contractService.upgradeContract(
        supplier_uuid,
        business_id,
        user_uuid,
        value,
      );
      return ApiResponse.created(
        res,
        'Contract version incremented actively pushing previous to expiry natively.',
        nextVersion,
      );
    } catch (err) {
      next(err);
    }
  }

  async cancel(req, res, next) {
    try {
      const { business_id } = req.user;
      const { supplier_uuid } = req.params;

      const { error, value } = supplierValidator.cancelContractSchema.validate(req.body, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      await contractService.cancelContract(supplier_uuid, business_id, value.cancel_reason);
      return ApiResponse.success(res, `Contract cancelled successfully on supplier layer.`);
    } catch (err) {
      next(err);
    }
  }

  async list(req, res, next) {
    try {
      const { business_id } = req.user;

      const { error, value } = supplierValidator.queryContractSchema.validate(req.query, {
        abortEarly: false,
      });
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await contractService.listContracts(business_id, value);
      return ApiResponse.success(res, `Contracts retrieved accurately.`, result);
    } catch (err) {
      next(err);
    }
  }

  /** GET /suppliers/:supplier_uuid/contracts — the same list limited to one supplier. */
  async listForSupplier(req, res, next) {
    try {
      const { business_id } = req.user;
      const { error, value } = supplierValidator.queryContractSchema.validate(
        { ...req.query, supplier_uuid: req.params.supplier_uuid },
        { abortEarly: false },
      );
      if (error) {
        throw ApiError.badRequest(
          'Validation failed',
          error.details.map((x) => ({ field: x.path[0], message: x.message })),
        );
      }

      const result = await contractService.listContracts(business_id, value);
      return ApiResponse.success(res, 'Contracts retrieved.', result);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ContractController();
