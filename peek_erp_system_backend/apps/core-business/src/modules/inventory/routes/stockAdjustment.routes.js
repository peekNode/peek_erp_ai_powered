const express = require('express');
const stockAdjustmentController = require('../controllers/stockAdjustment.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');

const router = express.Router();

router.use(authMiddleware);

router.post('/', stockAdjustmentController.create);
router.get('/', stockAdjustmentController.list);
router.get('/:id', stockAdjustmentController.get);
router.put('/:id/approve', stockAdjustmentController.approve);
router.put('/:id/reject', stockAdjustmentController.reject);

module.exports = router;
