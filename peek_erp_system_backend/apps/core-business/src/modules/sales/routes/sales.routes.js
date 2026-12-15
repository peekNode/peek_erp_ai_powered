const express = require('express');
const salesController = require('../controllers/sales.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const suggestions = require('../controllers/suggestion.controller');
const quotations = require('../controllers/quotation.controller');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

// ── Core Sales POS flow ───────────────────────────────────────────────────────
router.post('/', salesController.create); // Create + complete atomically
router.post('/draft', salesController.saveDraft); // Save as draft (no stock/payment)
router.get('/checkout-queue', salesController.getCheckoutQueue); // Pending checkout queue
router.get('/', salesController.list);
router.get('/suggestions', suggestions.list); // Goes well with what is on the bill
router.post('/suggestions/results', suggestions.saveResults);

// ── Quotations ────────────────────────────────────────────────────────────────
router.get('/quotations', quotations.list);
router.post('/quotations', quotations.create);
router.get('/quotations/:id', quotations.getById);
router.patch('/quotations/:id/cancel', quotations.cancel);

router.get('/:id', salesController.getById);
router.put('/:id/complete', salesController.completeDraft); // Complete a draft
router.put('/:id/cancel', salesController.cancel); // Cancel a DRAFT only
router.patch('/:id/checkout', salesController.checkout); // Mark as checked out
router.post('/:id/return', salesController.createReturn); // Return a completed sale

module.exports = router;
