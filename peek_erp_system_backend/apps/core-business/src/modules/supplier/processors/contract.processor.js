const contractRepository = require('../repositories/contract.repository');
const supplierRepository = require('../repositories/supplier.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { generateCode } = require('../../../utils/codeGenerator');

class ContractProcessor {
  /**
   * Initializes the very first contract safely.
   * If an active contract already exists, it explicitly rejects to force updates through `upgradeVersion`.
   */
  async createInitial(supplierUuid, businessId, payload, transaction) {
    if (!transaction) throw ApiError.internal('ContractProcessor requires a transaction.');

    const supplier = await supplierRepository.findByUuidAndBusiness(supplierUuid, businessId);
    if (!supplier) throw ApiError.notFound('Supplier does not exist.');
    if (supplier.status === 'inactive')
      throw ApiError.badRequest('Cannot create contracts for inactive suppliers.');

    const { start_date, end_date } = payload;
    if (new Date(start_date) >= new Date(end_date)) {
      throw ApiError.badRequest('start_date must be strictly before end_date.');
    }

    // Lock to ensure no parallel first-creations
    const existingActive = await contractRepository.findActiveBySupplierLock(
      supplierUuid,
      businessId,
      transaction,
    );
    if (existingActive) {
      throw ApiError.badRequest(
        'Supplier already has an active contract. Use the update flow to generate a new version.',
      );
    }

    if (!payload.contract_code) {
      payload.contract_code = await generateCode('CTR', businessId, contractRepository);
    }

    const contractData = {
      ...payload,
      supplier_uuid: supplierUuid,
      business_id: businessId,
      version: 1,
      status: 'active',
    };

    const newContract = await contractRepository.create(contractData, transaction);
    logger.info(`Contract V1 initialized for Supplier ${supplierUuid}`);
    return newContract;
  }

  /**
   * The core versioning engine. NEVER overwrites.
   * Clones context, increments version, safely overrides the prior lock status -> expired.
   */
  async upgradeVersion(supplierUuid, businessId, payload, transaction) {
    if (!transaction) throw ApiError.internal('ContractProcessor requires a transaction.');

    const supplier = await supplierRepository.findByUuidAndBusiness(supplierUuid, businessId);
    if (!supplier || supplier.status === 'inactive') {
      throw ApiError.badRequest('Invalid or inactive supplier.');
    }

    const { start_date, end_date } = payload;
    if (new Date(start_date) >= new Date(end_date)) {
      throw ApiError.badRequest('start_date must be strictly before end_date.');
    }

    // 1. Lock actively running contract (Guaranteeing single state of truth flow)
    const existingActive = await contractRepository.findActiveBySupplierLock(
      supplierUuid,
      businessId,
      transaction,
    );
    if (!existingActive) {
      throw ApiError.notFound('No active contract found to version. Use initial creation instead.');
    }

    // 2. Expire the old contract mathematically ensuring no crossover
    await contractRepository.updateStatus(existingActive.uuid, 'expired', null, transaction);

    // 3. Clone and bump version
    const nextVersion = parseInt(existingActive.version, 10) + 1;

    if (!payload.contract_code) {
      payload.contract_code = await generateCode('CTR', businessId, contractRepository);
    }

    const nextContractData = {
      contact_person_uuid: payload.contact_person_uuid || existingActive.contact_person_uuid,
      supplier_uuid: supplierUuid,
      business_id: businessId,
      contract_code: payload.contract_code,
      start_date: payload.start_date,
      end_date: payload.end_date,
      created_by: payload.created_by,

      version: nextVersion,
      status: 'active',
    };

    const nextContract = await contractRepository.create(nextContractData, transaction);

    logger.info(
      `Contract mapping for ${supplierUuid} bumped from V${existingActive.version} -> V${nextVersion}`,
    );
    return nextContract;
  }

  /**
   * Simple logic terminating the currently active contract requiring bounds justifications natively
   */
  async terminateActive(supplierUuid, businessId, cancelReason, transaction) {
    if (!transaction) throw ApiError.internal('ContractProcessor requires a transaction.');
    if (!cancelReason || cancelReason.length < 3) {
      throw ApiError.badRequest(
        'A valid cancel_reason is required to terminate an active contract.',
      );
    }

    const existingActive = await contractRepository.findActiveBySupplierLock(
      supplierUuid,
      businessId,
      transaction,
    );
    if (!existingActive) {
      throw ApiError.notFound('No active contract found to terminate.');
    }

    await contractRepository.updateStatus(
      existingActive.uuid,
      'cancelled',
      cancelReason,
      transaction,
    );

    logger.info(
      `Contract V${existingActive.version} manually terminated for ${supplierUuid}. Reason: ${cancelReason}`,
    );
    return true;
  }
}

module.exports = new ContractProcessor();
