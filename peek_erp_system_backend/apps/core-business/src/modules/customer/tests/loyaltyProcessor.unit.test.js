const loyaltyProcessor = require('../processors/loyalty.processor');
const loyaltyRepository = require('../repositories/loyalty.repository');
const loyaltyHistoryRepository = require('../repositories/loyaltyHistory.repository');
const customerRepository = require('../repositories/customer.repository');
const ApiError = require('../../../utils/ApiError');

jest.mock('../repositories/loyalty.repository');
jest.mock('../repositories/loyaltyHistory.repository');
jest.mock('../repositories/customer.repository');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('LoyaltyProcessor Unit Tests', () => {
  const mockTransaction = { commit: jest.fn(), rollback: jest.fn(), LOCK: { UPDATE: 'UPDATE' } };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects duplicate history_code to enforce idempotency natively', async () => {
    loyaltyHistoryRepository.checkExists.mockResolvedValue(true);

    await expect(
      loyaltyProcessor.processPoints(
        'cust-1',
        'biz-1',
        { points: 10, transaction_type: 'earn', history_code: 'DUP-001' },
        mockTransaction,
      ),
    ).rejects.toThrow(/Duplicate transaction identifier/);
  });

  it('blocks negative loyalty redemptions securely under lock', async () => {
    loyaltyHistoryRepository.checkExists.mockResolvedValue(false);
    loyaltyRepository.findByCustomerUuidLock.mockResolvedValue({
      uuid: 'loyalty-1',
      points_balance: 50,
      redeemed_points: 10,
    });

    await expect(
      loyaltyProcessor.processPoints(
        'cust-1',
        'biz-1',
        { points: 100, transaction_type: 'redeem' },
        mockTransaction,
      ),
    ).rejects.toThrow(/Insufficient loyalty points/);
  });

  it('processes earn successfully deriving addition perfectly', async () => {
    loyaltyHistoryRepository.checkExists.mockResolvedValue(false);
    loyaltyRepository.findByCustomerUuidLock.mockResolvedValue({
      uuid: 'loyalty-1',
      points_balance: 50,
      redeemed_points: 10,
    });
    loyaltyHistoryRepository.create.mockResolvedValue({ uuid: 'history-1' });
    customerRepository.updateBadge.mockResolvedValue(true);

    await loyaltyProcessor.processPoints(
      'cust-1',
      'biz-1',
      { points: 50, transaction_type: 'earn' },
      mockTransaction,
    );

    expect(loyaltyRepository.updateTotals).toHaveBeenCalledWith(
      'loyalty-1',
      100,
      10,
      mockTransaction,
    );
    expect(loyaltyHistoryRepository.create).toHaveBeenCalledTimes(1);
  });

  it('processes redeem successfully extracting accurately and boosting redeemed metric', async () => {
    loyaltyHistoryRepository.checkExists.mockResolvedValue(false);
    loyaltyRepository.findByCustomerUuidLock.mockResolvedValue({
      uuid: 'loyalty-1',
      points_balance: 100,
      redeemed_points: 10,
    });
    loyaltyHistoryRepository.create.mockResolvedValue({ uuid: 'history-1' });
    customerRepository.updateBadge.mockResolvedValue(true);

    await loyaltyProcessor.processPoints(
      'cust-1',
      'biz-1',
      { points: 20, transaction_type: 'redeem' },
      mockTransaction,
    );

    expect(loyaltyRepository.updateTotals).toHaveBeenCalledWith(
      'loyalty-1',
      80,
      30,
      mockTransaction,
    );
    expect(loyaltyHistoryRepository.create).toHaveBeenCalledTimes(1);
  });
});
