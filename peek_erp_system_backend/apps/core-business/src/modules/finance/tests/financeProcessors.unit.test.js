const bankProcessor = require('../processors/bank.processor');
const creditProcessor = require('../processors/credit.processor');
const chequeProcessor = require('../processors/cheque.processor');
const bankRepository = require('../repositories/bank.repository');
const bankTransactionRepository = require('../repositories/bankTransaction.repository');
const creditRepository = require('../repositories/credit.repository');
const creditPaymentRepository = require('../repositories/creditPayment.repository');
const chequeRepository = require('../repositories/cheque.repository');
const ApiError = require('../../../utils/ApiError');

jest.mock('../repositories/bank.repository');
jest.mock('../repositories/bankTransaction.repository');
jest.mock('../repositories/credit.repository');
jest.mock('../repositories/creditPayment.repository');
jest.mock('../repositories/cheque.repository');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('Finance Processors Unit Tests', () => {
  const mockTransaction = { commit: jest.fn(), rollback: jest.fn(), LOCK: { UPDATE: 'UPDATE' } };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('BankProcessor', () => {
    it('throws error if bank does not exist', async () => {
      bankRepository.findByUuidAndBusinessLock.mockResolvedValue(null);

      await expect(
        bankProcessor.processTransaction(
          'bank-1',
          'biz-1',
          { amount: 100, transaction_type: 'credit' },
          mockTransaction,
        ),
      ).rejects.toThrow(ApiError);
    });

    it('denies debit that results in negative balance', async () => {
      bankRepository.findByUuidAndBusinessLock.mockResolvedValue({
        uuid: 'bank-1',
        current_balance: 50.0,
      });

      await expect(
        bankProcessor.processTransaction(
          'bank-1',
          'biz-1',
          { amount: 100, transaction_type: 'debit' },
          mockTransaction,
        ),
      ).rejects.toThrow(/Insufficient funds/);
    });

    it('updates balance accurately on credit', async () => {
      bankRepository.findByUuidAndBusinessLock.mockResolvedValue({
        uuid: 'bank-1',
        current_balance: 50.0,
      });
      bankTransactionRepository.create.mockResolvedValue({ uuid: 'tx-1' });

      await bankProcessor.processTransaction(
        'bank-1',
        'biz-1',
        { amount: 100, transaction_type: 'credit' },
        mockTransaction,
      );

      expect(bankRepository.updateBalance).toHaveBeenCalledWith('bank-1', 150.0, mockTransaction);
      expect(bankTransactionRepository.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('CreditProcessor', () => {
    it('blocks overpayments logically safely locking row', async () => {
      creditRepository.findByUuidAndBusinessLock.mockResolvedValue({
        uuid: 'credit-1',
        amount: 1000.0,
        status: 'active',
        payments: [{ amount: 500.0 }],
      });

      await expect(
        creditProcessor.processPayment('credit-1', 'biz-1', { amount: 600.0 }, mockTransaction),
      ).rejects.toThrow(/Overpayment/);
    });

    it('auto transitions to settled status when remainder is exactly 0', async () => {
      creditRepository.findByUuidAndBusinessLock.mockResolvedValue({
        uuid: 'credit-1',
        amount: 1000.0,
        status: 'active',
        payments: [{ amount: 500.0 }],
      });

      await creditProcessor.processPayment('credit-1', 'biz-1', { amount: 500.0 }, mockTransaction);

      expect(creditRepository.updateStatus).toHaveBeenCalledWith(
        'credit-1',
        'settled',
        mockTransaction,
      );
    });
  });

  describe('ChequeProcessor', () => {
    it('creates reversing counter entry upon bounce if previously cleared', async () => {
      chequeRepository.findByUuidAndBusinessLock.mockResolvedValue({
        uuid: 'cheque-1',
        status: 'cleared',
        amount: 500.0,
        transaction_type: 'out', // outgoing cheque, e.g. payment issued
        bank_uuid: 'bank-1',
        cheque_no: 'CHQ001',
      });

      // Because it calls bankProcessor internally, let's mock the internal bank flow
      jest.spyOn(bankProcessor, 'processTransaction').mockResolvedValue({});

      await chequeProcessor.updateStatus('cheque-1', 'biz-1', 'bounced', mockTransaction);

      expect(chequeRepository.updateStatus).toHaveBeenCalledWith(
        'cheque-1',
        'bounced',
        mockTransaction,
      );
      expect(bankProcessor.processTransaction).toHaveBeenCalledWith(
        'bank-1',
        'biz-1',
        expect.objectContaining({
          transaction_type: 'credit',
          reason: expect.stringContaining('Reverse Entry'),
        }),
        mockTransaction,
      );
    });
  });
});
