const analyticsProcessor = require('../processors/analytics.processor');
const analyticsRepository = require('../repositories/analytics.repository');

jest.mock('../repositories/analytics.repository');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('AnalyticsProcessor Unit Tests', () => {
  const mockTransaction = { commit: jest.fn(), rollback: jest.fn(), LOCK: { UPDATE: 'UPDATE' } };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processEventDeltas', () => {
    it('throws error if day inherently sits in locked status restricting generic mutations completely', async () => {
      analyticsRepository.ensureRecordExists.mockResolvedValue(true);
      analyticsRepository.findByUniqueKeyLock.mockResolvedValue({
        status: 'locked',
        uuid: 'analytics-id',
      });

      await expect(
        analyticsProcessor.processEventDeltas(
          'biz-1',
          'branch-1',
          '2025-10-10',
          { total_sales_amount: 100 },
          mockTransaction,
        ),
      ).rejects.toThrow(/is already locked/);

      expect(analyticsRepository.appendDeltas).not.toHaveBeenCalled();
    });

    it('safely merges arrays generating computed properties natively bypassing local aggregations', async () => {
      analyticsRepository.ensureRecordExists.mockResolvedValue(true);
      analyticsRepository.findByUniqueKeyLock.mockResolvedValue({
        uuid: 'analytics-id',
        status: 'calculated',
        total_sales_amount: '100.00',
        total_orders_count: 1,
        average_order_value: '100.00',
      });
      analyticsRepository.appendDeltas.mockResolvedValue(true);

      const deltas = { total_sales_amount: 100.0, total_orders_count: 1 };
      await analyticsProcessor.processEventDeltas(
        'biz-1',
        'branch-1',
        '2025-10-10',
        deltas,
        mockTransaction,
      );

      // New Total Sales = 200, Orders = 2 -> AOV = 100
      // AOV delta should be 0 because 100 - 100 = 0.
      expect(analyticsRepository.appendDeltas).toHaveBeenCalledWith(
        'analytics-id',
        expect.objectContaining({
          total_sales_amount: 100,
          total_orders_count: 1,
          average_order_value: 0,
        }),
        mockTransaction,
      );
    });

    it('generates exact AOV difference when structurally uneven mutations hit', async () => {
      analyticsRepository.ensureRecordExists.mockResolvedValue(true);
      analyticsRepository.findByUniqueKeyLock.mockResolvedValue({
        uuid: 'req-2',
        status: 'draft',
        total_sales_amount: '50.00',
        total_orders_count: 5,
        average_order_value: '10.00',
      });
      analyticsRepository.appendDeltas.mockResolvedValue(true);

      const deltas = { total_sales_amount: 50.0 }; // Missing orders delta
      await analyticsProcessor.processEventDeltas(
        'biz-1',
        'branch-1',
        '2025-10-10',
        deltas,
        mockTransaction,
      );

      // New Sales = 100, Orders = 5 -> AOV = 20
      // AOV delta = 20 - 10 = +10
      expect(analyticsRepository.appendDeltas).toHaveBeenCalledWith(
        'req-2',
        expect.objectContaining({
          average_order_value: 10,
        }),
        mockTransaction,
      );
    });
  });
});
