const express = require('express');
const creditController = require('../controllers/credit.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', creditController.create);
router.get('/', creditController.list);
router.post('/:id/payments', creditController.processPayment);

module.exports = router;
