const contractProcessor = require('../processors/contract.processor');
const contractRepository = require('../repositories/contract.repository');
const supplierRepository = require('../repositories/supplier.repository');
const ApiError = require('../../../utils/ApiError');

jest.mock('../repositories/contract.repository');
jest.mock('../repositories/supplier.repository');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('ContractProcessor Unit Tests', () => {
  const mockTransaction = { commit: jest.fn(), rollback: jest.fn(), LOCK: { UPDATE: 'UPDATE' } };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createInitial', () => {
    it('throws error if an active contract already natively exists under supplier', async () => {
      supplierRepository.findByUuidAndBusiness.mockResolvedValue({ status: 'active' });
      contractRepository.findActiveBySupplierLock.mockResolvedValue({ uuid: 'contract-1' });

      await expect(
        contractProcessor.createInitial(
          'supp-1',
          'biz-1',
          { start_date: '2025-01-01', end_date: '2025-12-31' },
          mockTransaction,
        ),
      ).rejects.toThrow(/already has an active contract/);
    });

    it('rejects if start_date is >= end_date logically', async () => {
      supplierRepository.findByUuidAndBusiness.mockResolvedValue({ status: 'active' });

      await expect(
        contractProcessor.createInitial(
          'supp-1',
          'biz-1',
          { start_date: '2025-12-31', end_date: '2025-01-01' },
          mockTransaction,
        ),
      ).rejects.toThrow(/must be strictly before end_date/);
    });
  });

  describe('upgradeVersion', () => {
    it('successfully bumps version and correctly pushes earlier array to expired status', async () => {
      supplierRepository.findByUuidAndBusiness.mockResolvedValue({ status: 'active' });
      contractRepository.findActiveBySupplierLock.mockResolvedValue({
        uuid: 'contract-v1',
        contact_person_uuid: 'person-1',
        version: 1,
      });
      contractRepository.create.mockResolvedValue({ uuid: 'contract-v2' });

      await contractProcessor.upgradeVersion(
        'supp-1',
        'biz-1',
        {
          contract_code: 'NEW-002',
          start_date: '2026-01-01',
          end_date: '2028-12-31',
        },
        mockTransaction,
      );

      // Verify old contract is expired
      expect(contractRepository.updateStatus).toHaveBeenCalledWith(
        'contract-v1',
        'expired',
        null,
        mockTransaction,
      );
      // Verify new contract version is incremented recursively
      expect(contractRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          version: 2,
          status: 'active',
          contact_person_uuid: 'person-1', // Inherited safely
        }),
        mockTransaction,
      );
    });

    it('throws error if supplier is inactive', async () => {
      supplierRepository.findByUuidAndBusiness.mockResolvedValue({ status: 'inactive' });

      await expect(
        contractProcessor.upgradeVersion(
          'supp-1',
          'biz-1',
          { start_date: '2026-01-01', end_date: '2028-12-31' },
          mockTransaction,
        ),
      ).rejects.toThrow(/Invalid or inactive supplier/);
    });
  });

  describe('terminateActive', () => {
    it('cancels contract mapping reason text explicitly', async () => {
      contractRepository.findActiveBySupplierLock.mockResolvedValue({
        uuid: 'contract-active',
        version: 3,
      });

      await contractProcessor.terminateActive(
        'supp-1',
        'biz-1',
        'Breach of agreement',
        mockTransaction,
      );

      expect(contractRepository.updateStatus).toHaveBeenCalledWith(
        'contract-active',
        'cancelled',
        'Breach of agreement',
        mockTransaction,
      );
    });
  });
});
