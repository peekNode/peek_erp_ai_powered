const express = require('express');
const transactionController = require('../controllers/transaction.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.get('/overview', transactionController.getOverview);
router.post('/bank', transactionController.processBank);
router.post('/cash', transactionController.processCash);
router.get('/bank', transactionController.listBankEntries);
router.get('/cash', transactionController.listCashEntries);

module.exports = router;
