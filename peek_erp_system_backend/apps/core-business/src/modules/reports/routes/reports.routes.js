const express = require('express');
const reportsController = require('../controllers/reports.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');
const reportsPermission = require('../middlewares/reports-permission.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

// Catalog (RBAC-filtered)
router.get('/catalog', reportsPermission.catalog(), reportsController.catalog);

// Preview
router.get('/:reportKey/preview', reportsPermission.preview(), reportsController.preview);

// Export
router.get('/:reportKey/export', reportsPermission.export(), reportsController.export);

module.exports = router;
