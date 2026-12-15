const stockProcessor = require('../processors/stock.processor');
const currentStockRepository = require('../repositories/currentStock.repository');
const ApiError = require('../../../utils/ApiError');

jest.mock('../repositories/currentStock.repository');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('StockProcessor Unit Tests', () => {
  const mockTransaction = { commit: jest.fn(), rollback: jest.fn(), LOCK: { UPDATE: 'UPDATE' } };

  const baseBatchDef = {
    business_id: 'biz-123',
    branch_id: 'branch-123',
    product_uuid: 'prod-123',
    purchase_price: 10.0,
    expiry_date: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('process - IN Movement', () => {
    it('creates a new batch if none exists', async () => {
      currentStockRepository.findBatchAndLock.mockResolvedValue(null);
      currentStockRepository.createBatch.mockResolvedValue({ uuid: 'new-batch-1' });

      await stockProcessor.process(
        baseBatchDef,
        { direction: 'in', quantity: 50, selling_price: 15.0 },
        mockTransaction,
      );

      expect(currentStockRepository.findBatchAndLock).toHaveBeenCalledTimes(1);
      expect(currentStockRepository.createBatch).toHaveBeenCalledWith(
        expect.objectContaining({
          ...baseBatchDef,
          selling_price: 15.0,
          available_quantity: 50,
        }),
        mockTransaction,
      );
    });

    it('updates quantity if batch exists', async () => {
      currentStockRepository.findBatchAndLock.mockResolvedValue({
        uuid: 'batch-1',
        available_quantity: 10,
      });

      await stockProcessor.process(
        baseBatchDef,
        { direction: 'in', quantity: 20 },
        mockTransaction,
      );

      expect(currentStockRepository.updateQuantity).toHaveBeenCalledWith(
        'batch-1',
        30,
        mockTransaction,
      );
    });
  });

  describe('process - OUT Movement', () => {
    it('throws error if batch does not exist', async () => {
      currentStockRepository.findBatchAndLock.mockResolvedValue(null);

      await expect(
        stockProcessor.process(baseBatchDef, { direction: 'out', quantity: 10 }, mockTransaction),
      ).rejects.toThrow(ApiError);
    });

    it('throws error if out quantity is greater than available', async () => {
      currentStockRepository.findBatchAndLock.mockResolvedValue({
        uuid: 'batch-1',
        available_quantity: 5,
      });

      await expect(
        stockProcessor.process(baseBatchDef, { direction: 'out', quantity: 10 }, mockTransaction),
      ).rejects.toThrow(ApiError);
    });

    it('deducts quantity successfully', async () => {
      currentStockRepository.findBatchAndLock.mockResolvedValue({
        uuid: 'batch-1',
        available_quantity: 15,
      });

      await stockProcessor.process(
        baseBatchDef,
        { direction: 'out', quantity: 5 },
        mockTransaction,
      );

      expect(currentStockRepository.updateQuantity).toHaveBeenCalledWith(
        'batch-1',
        10,
        mockTransaction,
      );
    });

    it('sets batch quantity to zero (preserves row for referential integrity)', async () => {
      currentStockRepository.findBatchAndLock.mockResolvedValue({
        uuid: 'batch-1',
        available_quantity: 5,
      });

      await stockProcessor.process(
        baseBatchDef,
        { direction: 'out', quantity: 5 },
        mockTransaction,
      );

      expect(currentStockRepository.updateQuantity).toHaveBeenCalledWith(
        'batch-1',
        0,
        mockTransaction,
      );
      expect(currentStockRepository.deleteBatch).not.toHaveBeenCalled();
    });
  });
});
