const express = require('express');
const supplierController = require('../controllers/supplier.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

router.use(gatewayGuard);
router.use(authMiddleware);

router.post('/', supplierController.create);
router.get('/', supplierController.list);
router.get('/:id', supplierController.get);
router.put('/:id', supplierController.update);
router.put('/:id/status', supplierController.setStatus);

module.exports = router;
