const express = require('express');
const controller = require('../controllers/installment.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();
router.use(gatewayGuard);
router.use(authMiddleware);

// ── Plans ──────────────────────────────────────────────────────────────────
router.get('/plans', controller.listPlans);
router.post('/plans', controller.upsertPlan);
router.get('/plans/by-product/:productUuid', controller.getPlanForProduct);

// ── Calculator ─────────────────────────────────────────────────────────────
router.post('/calculate', controller.calculate);

// ── Contracts ──────────────────────────────────────────────────────────────
router.get('/contracts', controller.listContracts);
router.get('/contracts/:id', controller.getContract);
router.patch('/contracts/:id/status', controller.updateContractStatus);

// ── Installment Payments ───────────────────────────────────────────────────
router.post('/contracts/:id/payments', controller.recordPayment); // any amount
router.post('/contracts/:id/payments/preview', controller.previewPayment); // saves nothing
router.post('/contracts/:id/payments/:paymentId/record', controller.recordPayment); // up to this instalment

module.exports = router;
