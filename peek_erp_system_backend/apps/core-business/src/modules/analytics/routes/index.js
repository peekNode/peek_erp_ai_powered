const express = require('express');

const analyticsRoutes = require('./analytics.routes');

const router = express.Router();

// Root mount point abstracts the namespace cleanly matching `/api/v1/analytics`
router.use('/', analyticsRoutes);

module.exports = router;
