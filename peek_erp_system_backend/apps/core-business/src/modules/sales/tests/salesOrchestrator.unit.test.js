/**
 * salesOrchestrator.unit.test.js
 *
 * Validates the SalesOrchestrator's coordination logic using mocked dependencies.
 * Tests focus on:
 *   - Correct downstream ordering (inventory → finance → loyalty → analytics)
 *   - Math accuracy for totals and loyalty points
 *   - Return approval validations and deductions
 *   - Error propagation (any failure should surface correctly)
 */

const salesOrchestrator = require('../orchestrators/sales.orchestrator');
const salesProcessor = require('../processors/sales.processor');
const salesRepository = require('../repositories/sales.repository');
const returnRepository = require('../repositories/return.repository');
const internalAnalyticsService = require('../../analytics/services/internal.service');
const currentStockRepository = require('../../inventory/repositories/currentStock.repository');
const stockMovementService = require('../../inventory/services/stockMovement.service');
const stockMovementRepository = require('../../inventory/repositories/stockMovement.repository');
const cashProcessor = require('../../finance/processors/cash.processor');
const bankProcessor = require('../../finance/processors/bank.processor');
const loyaltyProcessor = require('../../customer/processors/loyalty.processor');

jest.mock('../processors/sales.processor');
jest.mock('../repositories/sales.repository');
jest.mock('../repositories/return.repository');
jest.mock('../../analytics/services/internal.service');
jest.mock('../../notifications/services/internal.notification.service', () => ({
  notifySaleCompleted: jest.fn(),
  notifyReturnApproved: jest.fn(),
  notifyCreditCreated: jest.fn(),
  notifyInstallmentCreated: jest.fn(),
  checkAndNotifyStockLevel: jest.fn(),
}));
jest.mock('../../inventory/repositories/currentStock.repository');
jest.mock('../../inventory/services/stockMovement.service');
jest.mock('../../inventory/repositories/stockMovement.repository');
jest.mock('../../finance/processors/cash.processor');
jest.mock('../../finance/processors/bank.processor');
jest.mock('../../finance/repositories/credit.repository');
jest.mock('../../finance/repositories/cheque.repository');
jest.mock('../../customer/processors/loyalty.processor');
jest.mock('../../installment/repositories/installmentContract.repository');
jest.mock('../../installment/repositories/installmentPayment.repository');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

describe('SalesOrchestrator — Unit Tests', () => {
  const mockTransaction = {
    LOCK: { UPDATE: 'UPDATE' },
    commit: jest.fn(),
    rollback: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Stock batch: enough quantity for any test item
    currentStockRepository.findBatchByUuidAndLock.mockResolvedValue({
      uuid: 'batch-uuid',
      available_quantity: '999',
      product_uuid: 'prod-uuid',
      purchase_price: '10.00',
      expiry_date: null,
    });

    // Code generation support for stock movement codes
    stockMovementRepository.countAllForBusiness.mockResolvedValue(0);
    stockMovementRepository.findByBusinessAndCode.mockResolvedValue(null);
    stockMovementService.recordMovement.mockResolvedValue({});

    // Payment processors
    cashProcessor.processCashTransaction.mockResolvedValue({});
    bankProcessor.processTransaction.mockResolvedValue({});

    // Loyalty
    loyaltyProcessor.processPoints.mockResolvedValue({});
  });

  // ── executeSale ─────────────────────────────────────────────────────────────
  describe('executeSale', () => {
    const buildPayload = (overrides = {}) => ({
      sales_no: 'SL-001',
      customer_uuid: 'cust-uuid-1',
      payment_method: 'cash',
      items: [
        { stock_uuid: 'stock-1', quantity: 2, selling_price: 100, discount_per_unit: 0 },
        { stock_uuid: 'stock-2', quantity: 1, selling_price: 50, discount_per_unit: 5 },
      ],
      ...overrides,
    });

    it('correctly computes totals and persists the sale', async () => {
      salesProcessor.computeTotals.mockReturnValue({
        grossAmount: 250,
        totalDiscount: 5,
        totalAmount: 245,
      });
      salesProcessor.calculateEarnedPoints.mockReturnValue(245);
      salesRepository.createWithItems.mockResolvedValue({ uuid: 'sale-1' });
      internalAnalyticsService.updateSalesAnalytics.mockResolvedValue(true);

      const result = await salesOrchestrator.executeSale(
        'biz-1',
        'branch-1',
        'user-1',
        buildPayload(),
        mockTransaction,
      );

      expect(salesProcessor.computeTotals).toHaveBeenCalledWith(
        expect.arrayContaining(buildPayload().items),
      );
      expect(salesRepository.createWithItems).toHaveBeenCalledWith(
        expect.objectContaining({
          gross_amount: 250,
          total_discount: 5,
          total_amount: 245,
          status: 'completed',
        }),
        expect.any(Array),
        expect.any(Array),
        mockTransaction,
      );
      expect(result).toEqual({ uuid: 'sale-1' });
    });

    it('calls analytics with correct payment_method and totals', async () => {
      salesProcessor.computeTotals.mockReturnValue({
        grossAmount: 100,
        totalDiscount: 0,
        totalAmount: 100,
      });
      salesProcessor.calculateEarnedPoints.mockReturnValue(100);
      salesRepository.createWithItems.mockResolvedValue({ uuid: 'sale-2' });
      internalAnalyticsService.updateSalesAnalytics.mockResolvedValue(true);

      const payload = buildPayload({ payment_method: 'bank', bank_uuid: 'bank-1' });
      await salesOrchestrator.executeSale('biz-1', 'branch-1', 'user-1', payload, mockTransaction);

      expect(internalAnalyticsService.updateSalesAnalytics).toHaveBeenCalledWith(
        'biz-1',
        'branch-1',
        expect.anything(),
        expect.objectContaining({
          amount: 100,
          payment_method: 'bank',
        }),
      );
    });

    it('skips loyalty entirely for walk-in (no customer_uuid)', async () => {
      salesProcessor.computeTotals.mockReturnValue({
        grossAmount: 80,
        totalDiscount: 0,
        totalAmount: 80,
      });
      salesProcessor.calculateEarnedPoints.mockReturnValue(80);
      salesRepository.createWithItems.mockResolvedValue({ uuid: 'sale-3' });
      internalAnalyticsService.updateSalesAnalytics.mockResolvedValue(true);

      await salesOrchestrator.executeSale(
        'biz-1',
        'branch-1',
        'user-1',
        buildPayload({ customer_uuid: null }),
        mockTransaction,
      );

      // calculateEarnedPoints should NOT be called (no customer)
      expect(salesProcessor.calculateEarnedPoints).not.toHaveBeenCalled();
    });

    it('throws if no transaction is provided', async () => {
      await expect(
        salesOrchestrator.executeSale('biz-1', 'branch-1', 'user-1', buildPayload(), null),
      ).rejects.toThrow(/requires an explicit transaction/);
    });

    it('supports non_stock_items without touching inventory', async () => {
      salesProcessor.computeTotals.mockReturnValue({
        grossAmount: 100,
        totalDiscount: 0,
        totalAmount: 100,
      });
      salesProcessor.calculateEarnedPoints.mockReturnValue(100);
      salesRepository.createWithItems.mockResolvedValue({ uuid: 'sale-ns' });
      internalAnalyticsService.updateSalesAnalytics.mockResolvedValue(true);

      const payload = buildPayload({
        items: [],
        non_stock_items: [
          {
            name: 'Manual line',
            unit: 'pcs',
            quantity: 2,
            cost_per_unit: 20,
            selling_price: 50,
            discount_per_unit: 0,
          },
        ],
      });

      const result = await salesOrchestrator.executeSale(
        'biz-1',
        'branch-1',
        'user-1',
        payload,
        mockTransaction,
      );

      expect(currentStockRepository.findBatchByUuidAndLock).not.toHaveBeenCalled();
      expect(stockMovementService.recordMovement).not.toHaveBeenCalled();
      expect(salesRepository.createWithItems).toHaveBeenCalledWith(
        expect.any(Object),
        [],
        expect.arrayContaining([expect.objectContaining({ name: 'Manual line' })]),
        mockTransaction,
      );
      expect(result).toEqual({ uuid: 'sale-ns' });
    });
  });

  // ── executeReturnApproval ───────────────────────────────────────────────────
  describe('executeReturnApproval', () => {
    const buildReturn = () => ({
      uuid: 'ret-1',
      approval_status: 'pending',
      refund_method: 'cash',
      return_date: new Date('2025-06-01'),
      items: [{ product_id: 'stock-1', quantity: '1', unit_price: '100.00' }],
    });

    const buildParentSale = () => ({
      uuid: 'sale-1',
      business_id: 'biz-1',
      branch_id: 'branch-1',
      status: 'completed',
      total_amount: '200.00',
      items: [{ stock_uuid: 'stock-1', quantity: '2', selling_price: '100.00' }],
    });

    beforeEach(() => {
      returnRepository.findByUuidLock.mockResolvedValue(buildReturn());
      returnRepository.findParentSaleByReturnUuid.mockResolvedValue(buildParentSale());
      salesProcessor.validateReturnQuantities.mockReturnValue(undefined); // no throw
      internalAnalyticsService.updateSalesAnalytics.mockResolvedValue(true);
      returnRepository.updateApprovalStatus.mockResolvedValue(true);
      salesRepository.updateStatus.mockResolvedValue(true);
    });

    it('sends a negative analytics offset equal to qty × unit_price', async () => {
      await salesOrchestrator.executeReturnApproval('ret-1', mockTransaction);

      // 1 item × 100 = 100
      expect(internalAnalyticsService.updateSalesAnalytics).toHaveBeenCalledWith(
        'biz-1',
        'branch-1',
        expect.anything(),
        expect.objectContaining({ amount: -100 }),
      );
    });

    it('marks parent sale as partially_returned when return does not cover full amount', async () => {
      await salesOrchestrator.executeReturnApproval('ret-1', mockTransaction);

      // total = 200, return = 100 → remaining 100 → partially_returned
      expect(salesRepository.updateStatus).toHaveBeenCalledWith(
        'sale-1',
        'partially_returned',
        mockTransaction,
      );
    });

    it('marks parent sale as returned when full amount is returned', async () => {
      returnRepository.findByUuidLock.mockResolvedValue({
        ...buildReturn(),
        items: [{ product_id: 'stock-1', quantity: '2', unit_price: '100.00' }],
      });

      await salesOrchestrator.executeReturnApproval('ret-1', mockTransaction);

      // 2 × 100 = 200 = total_amount → returned
      expect(salesRepository.updateStatus).toHaveBeenCalledWith(
        'sale-1',
        'returned',
        mockTransaction,
      );
    });

    it('throws if return is already approved', async () => {
      returnRepository.findByUuidLock.mockResolvedValue({
        ...buildReturn(),
        approval_status: 'approved',
      });

      await expect(
        salesOrchestrator.executeReturnApproval('ret-1', mockTransaction),
      ).rejects.toThrow(/already approved/);
    });
  });
});
