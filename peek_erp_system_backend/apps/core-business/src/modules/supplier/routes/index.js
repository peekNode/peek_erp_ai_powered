const express = require('express');

const supplierRoutes = require('./supplier.routes');
const contactRoutes = require('./contact.routes');
const contractRoutes = require('./contract.routes');
const contractController = require('../controllers/contract.controller');
const authMiddleware = require('../../../middlewares/auth.middleware');
const gatewayGuard = require('../../../middlewares/gateway-guard.middleware');

const router = express.Router();

// Primary Supplier resource
router.use('/suppliers', supplierRoutes);

// Nested routes merging params down the tree
router.use('/suppliers/:supplier_uuid/contacts', contactRoutes);
router.use('/suppliers/:supplier_uuid/contracts', contractRoutes);

// Global Contract list abstractly mapping all suppliers dynamically
router.get('/contracts', gatewayGuard, authMiddleware, contractController.list);

module.exports = router;
