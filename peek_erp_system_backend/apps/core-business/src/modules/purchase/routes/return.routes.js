const express = require('express');
const returnController = require('../controllers/return.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', returnController.constructPendingReturn);

// Explicit manual interventions controlling database drops
router.put('/:id/approve', returnController.hitApproval);
router.put('/:id/reject', returnController.hitRejection);

module.exports = router;
