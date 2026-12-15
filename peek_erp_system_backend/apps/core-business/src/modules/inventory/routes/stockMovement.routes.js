const express = require('express');
const stockMovementController = require('../controllers/stockMovement.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', stockMovementController.create);
router.get('/', stockMovementController.list);

module.exports = router;
