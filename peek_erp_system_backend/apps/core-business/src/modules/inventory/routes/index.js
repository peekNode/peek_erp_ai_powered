const express = require('express');

const stockMovementRoutes = require('./stockMovement.routes');
const currentStockRoutes = require('./currentStock.routes');
const stockAdjustmentRoutes = require('./stockAdjustment.routes');

const router = express.Router();

router.use('/movements', stockMovementRoutes);
router.use('/current', currentStockRoutes);
router.use('/adjustments', stockAdjustmentRoutes);

module.exports = router;
