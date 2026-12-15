const express = require('express');
const eventRoutes = require('./routes/event.routes');
const templateRoutes = require('./routes/template.routes');

const router = express.Router();

router.use('/events', eventRoutes);
router.use('/templates', templateRoutes);

module.exports = router;
