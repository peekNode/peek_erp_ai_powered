const express = require('express');

const salesRoutes = require('./sales.routes');
const returnRoutes = require('./return.routes');

const router = express.Router();

router.use('/', salesRoutes);
router.use('/returns', returnRoutes);

module.exports = router;
