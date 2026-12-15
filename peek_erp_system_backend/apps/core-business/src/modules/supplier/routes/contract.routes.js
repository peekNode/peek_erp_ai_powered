const express = require('express');
const contractController = require('../controllers/contract.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router({ mergeParams: true });

router.use(gatewayGuard);
router.use(authMiddleware);

router.get('/', contractController.listForSupplier);
router.post('/', contractController.init);
router.post('/upgrade', contractController.upgrade);
router.put('/cancel', contractController.cancel);

// Note: To list globally, it relies on /contracts independent of supplier parameters
// But we'll leave it here and map cleanly in the index router.

module.exports = router;
