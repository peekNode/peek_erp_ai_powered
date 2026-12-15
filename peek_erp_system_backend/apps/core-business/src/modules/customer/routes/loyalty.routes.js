const express = require('express');
const loyaltyController = require('../controllers/loyalty.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

// Abstract global summary
router.get('/summary', loyaltyController.getSummary);

// Concrete customer specific derivations
router.get('/:customer_uuid', loyaltyController.getBalance);
router.get('/:customer_uuid/history', loyaltyController.getHistory);
router.post('/:customer_uuid/earn', loyaltyController.earnPoints);
router.post('/:customer_uuid/redeem', loyaltyController.redeemPoints);

module.exports = router;
