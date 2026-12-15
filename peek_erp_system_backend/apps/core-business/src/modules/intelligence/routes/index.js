'use strict';

const express = require('express');
const auth = require('../../../middlewares/auth.middleware');
const c = require('../controllers/intelligence.controller');

// Permissions (BACKEND:AI:*) are enforced by the API gateway; each tool checks its own again.
const router = express.Router();
router.use(auth);

router.post('/chat', c.chat);
router.get('/status', c.status);
router.patch('/preferences', c.preferences);
router.get('/insights', c.insights);
router.get('/usage', c.usage);
router.post('/explain', c.explain);
router.get('/guide', c.guide);
router.get('/inventory-plan', c.inventoryPlan);
router.get('/provider', c.getProviderSettings);
router.put('/provider', c.saveProviderSettings);
router.get('/conversations', c.listConversations);
router.get('/conversations/:id', c.getConversation);
router.delete('/conversations/:id', c.deleteConversation);
router.post('/messages/:id/feedback', c.messageFeedback);
router.post('/recommendations/:id/feedback', c.recommendationFeedback);

// Drafts prepared by the assistant. Only /approve changes anything in the business.
router.get('/actions', c.listActions);
router.post('/actions', c.prepareAction);
router.post('/actions/:id/approve', c.approveAction);
router.post('/actions/:id/reject', c.rejectAction);

module.exports = router;
