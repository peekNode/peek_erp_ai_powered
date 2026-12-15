const express = require('express');
const purchaseController = require('../controllers/purchase.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', purchaseController.create);
router.get('/', purchaseController.list);
router.get('/:id', purchaseController.getOne);

// Core lifecycle transitions
router.put('/:id/receive', purchaseController.receiveOrder);
router.put('/:id/cancel', purchaseController.cancelOrder);
// Atomic: receive + payment in one transaction
router.put('/:id/complete', purchaseController.completeOrder);

module.exports = router;
