const purchaseOrchestrator = require('../orchestrators/purchase.orchestrator');
const purchaseProcessor = require('../processors/purchase.processor');
const purchaseRepository = require('../repositories/purchase.repository');
const returnRepository = require('../repositories/return.repository');
const internalAnalyticsService = require('../../analytics/services/internal.service');
const stockMovementRepository = require('../../inventory/repositories/stockMovement.repository');
const stockProcessor = require('../../inventory/processors/stock.processor');

// As constructed, Orchestrator mocks `mockInventoryService` structurally inside itself directly.
// To observe hooks, we will mock the analytics arrays globally here.
jest.mock('../../analytics/services/internal.service');
jest.mock('../../notifications/services/internal.notification.service', () => ({
  notifyPurchaseReceived: jest.fn(),
}));
jest.mock('../../../utils/codeGenerator', () => ({ generateCode: jest.fn(async (p) => `${p}-0001`) }));
jest.mock('../processors/purchase.processor');
jest.mock('../repositories/purchase.repository');
jest.mock('../repositories/return.repository');
jest.mock('../../inventory/repositories/stockMovement.repository');
jest.mock('../../inventory/processors/stock.processor');
jest.mock('../../../globals/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('PurchaseOrchestrator Unit Tests', () => {
  const mockTransaction = { commit: jest.fn(), rollback: jest.fn(), LOCK: { UPDATE: 'UPDATE' } };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('executeReceive', () => {
    it('throws error logically if purchase processor natively blocks transitions due to missing arrays', async () => {
      purchaseProcessor.precheckReceive.mockResolvedValue({
        uuid: 'pur-1',
        items: [], // Empty items
      });

      await expect(
        purchaseOrchestrator.executeReceive('pur-1', 'biz-1', mockTransaction),
      ).rejects.toThrow(/zero items/);
    });

    it('safely iterates multi-items generating analytical summation effectively', async () => {
      const mockPurchase = {
        uuid: 'pur-1',
        business_id: 'biz-1',
        branch_id: 'branch-1',
        purchase_no: 'PO-0001',
        created_by: 'user-1',
        items: [
          {
            stock_uuid: 'item-1',
            quantity: '5.0',
            purchase_price: '10.00',
            selling_price: '15.00',
            min_price: '9.00',
            last_price: '10.00',
          },
          {
            stock_uuid: 'item-2',
            quantity: '2.0',
            purchase_price: '50.00',
            selling_price: '60.00',
            min_price: '45.00',
            last_price: '50.00',
          },
        ],
      };

      purchaseProcessor.precheckReceive.mockResolvedValue(mockPurchase);
      internalAnalyticsService.updatePaymentAnalytics.mockResolvedValue(true);
      purchaseRepository.updateStatus.mockResolvedValue(true);
      stockMovementRepository.countAllForBusiness.mockResolvedValue(0);
      stockMovementRepository.findByBusinessAndCode.mockResolvedValue(null);
      stockMovementRepository.create.mockResolvedValue({});
      stockProcessor.process.mockResolvedValue(true);

      const result = await purchaseOrchestrator.executeReceive('pur-1', 'biz-1', mockTransaction);

      // (5 * 10) + (2 * 50) = 150
      expect(internalAnalyticsService.updatePaymentAnalytics).toHaveBeenCalledWith(
        'biz-1',
        'branch-1',
        expect.any(Date),
        { expense_amount: 150 },
      );
      expect(purchaseRepository.updateStatus).toHaveBeenCalledWith(
        'pur-1',
        'received',
        mockTransaction,
      );
      expect(result).toMatchObject({ uuid: 'pur-1' });
    });
  });

  describe('executeReturnApproval', () => {
    it('properly hooks negative analytic subtractions correctly isolating bounds', async () => {
      purchaseProcessor.precheckReturnApprove.mockResolvedValue({
        purchaseReturn: {
          uuid: 'ret-1',
          return_date: new Date('2025-01-01'),
          items: [{ product_id: 'prod-A', quantity: '10.0', unit_cost: '2.50' }],
        },
        originalPurchase: {
          uuid: 'pur-1',
          business_id: 'biz-1',
          branch_id: 'branch-1',
          status: 'received',
        },
      });

      stockMovementRepository.countAllForBusiness.mockResolvedValue(0);
      stockMovementRepository.findByBusinessAndCode.mockResolvedValue(null);
      stockMovementRepository.create.mockResolvedValue({});
      stockProcessor.process.mockResolvedValue(true);
      purchaseRepository.updateStatus.mockResolvedValue(true);
      returnRepository.updateStatus.mockResolvedValue(true);
      internalAnalyticsService.updatePaymentAnalytics.mockResolvedValue(true);

      await purchaseOrchestrator.executeReturnApproval('ret-1', 'biz-1', mockTransaction);

      // (10 * 2.50) = 25 -> Should be -Math.abs(25) = -25 natively
      expect(internalAnalyticsService.updatePaymentAnalytics).toHaveBeenCalledWith(
        'biz-1',
        'branch-1',
        new Date('2025-01-01'),
        { expense_amount: -25 },
      );

      expect(purchaseRepository.updateStatus).toHaveBeenCalledWith(
        'pur-1',
        'partially_returned',
        mockTransaction,
      );
    });
  });
});
