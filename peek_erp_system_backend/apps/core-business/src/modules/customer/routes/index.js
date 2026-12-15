const express = require('express');

const customerRoutes = require('./customer.routes');
const loyaltyRoutes = require('./loyalty.routes');

const router = express.Router();

router.use('/', customerRoutes);
router.use('/loyalty', loyaltyRoutes);

module.exports = router;
