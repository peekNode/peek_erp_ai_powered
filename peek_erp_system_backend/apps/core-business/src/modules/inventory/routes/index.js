const express = require('express');

const stockMovementRoutes = require('./stockMovement.routes');
const currentStockRoutes = require('./currentStock.routes');
const stockAdjustmentRoutes = require('./stockAdjustment.routes');
const expiryRoutes = require('./expiry.routes');

const router = express.Router();

router.use('/movements', stockMovementRoutes);
router.use('/current', currentStockRoutes);
router.use('/adjustments', stockAdjustmentRoutes);
router.use('/expiry', expiryRoutes);

module.exports = router;
