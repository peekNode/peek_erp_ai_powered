const express = require('express');
const EventController = require('../controllers/event.controller');

const router = express.Router();

// Webhook or internal service ingress for firing a notification
router.post('/', EventController.ingestEvent);

module.exports = router;
