const express = require('express');
const analyticsController = require('../controllers/analytics.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

// ── Daily analytics (existing) ────────────────────────────────────────────────
router.get('/', analyticsController.list);
// Compatibility aliases for API Gateway + frontend dashboard widgets
router.get('/overview', analyticsController.overview);
router.get('/dashboard', analyticsController.list);
router.get('/revenue', analyticsController.list);
router.get('/branches', analyticsController.list);
router.post('/recalculate', analyticsController.recalculate);
router.put('/:id/finalize', analyticsController.setStatusFinalized);
router.put('/:id/lock', analyticsController.setStatusLocked);

// ── Advanced analytics modules ────────────────────────────────────────────────
router.get('/sales-analysis', analyticsController.salesAnalysis);
router.get('/inventory-analysis', analyticsController.inventoryAnalysis);
router.get('/customer-analysis', analyticsController.customerAnalysis);
router.get('/profit-analysis', analyticsController.profitAnalysis);
router.get('/supplier-analysis', analyticsController.supplierAnalysis);
router.get('/basket-analysis', analyticsController.basketAnalysis);
router.get('/transaction-analysis', analyticsController.transactionAnalysis);
router.get('/discount-analysis', analyticsController.discountAnalysis);
router.get('/demand-forecast', analyticsController.demandForecast);
router.get('/time-analysis', analyticsController.timeAnalysis);
router.get('/pricing-analysis', analyticsController.pricingAnalysis);
router.get('/top-products', analyticsController.topProducts);

module.exports = router;
