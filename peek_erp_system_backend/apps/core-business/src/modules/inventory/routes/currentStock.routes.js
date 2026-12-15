const express = require('express');
const currentStockController = require('../controllers/currentStock.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', currentStockController.list);

module.exports = router;
