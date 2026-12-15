const express = require('express');

const purchaseRoutes = require('./purchase.routes');
const returnRoutes = require('./return.routes');

const router = express.Router();

router.use('/', purchaseRoutes);
router.use('/returns', returnRoutes);

module.exports = router;
