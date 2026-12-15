const express = require('express');
const returnController = require('../controllers/return.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

// ── Return lifecycle ──────────────────────────────────────────────────────────
router.post('/', returnController.create);
router.put('/:id/approve', returnController.approve); // Full orchestration reversal
router.put('/:id/reject', returnController.reject); // No downstream impact

module.exports = router;
