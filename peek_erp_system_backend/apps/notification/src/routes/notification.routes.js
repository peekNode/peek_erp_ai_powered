const express = require('express');
const NotificationController = require('../controllers/notification.controller');
const authMiddleware = require('../middlewares/auth.middleware');
const requireRole = require('../middlewares/role.middleware');

const router = express.Router();

// Apply auth middleware to all notification routes.
router.use(authMiddleware);

// --- User APIs ---
router.get('/my', NotificationController.getMyNotifications);
router.patch('/read-all', NotificationController.markAllAsRead);
router.patch('/:id/read', NotificationController.markAsRead);

// --- Admin / System APIs ---
const adminRoles = ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'SYSTEM'];

router.post('/events', requireRole(adminRoles), NotificationController.createEvent);
router.get('/events/:id', requireRole(adminRoles), NotificationController.getEvent);

// --- Internal Trigger APIs (SMS/Email) ---
router.post('/send', NotificationController.sendNotification);
router.post('/send/sms', requireRole(adminRoles), NotificationController.triggerSms);

router.post('/send/email', requireRole(adminRoles), NotificationController.triggerEmail);

// Fallback for explicit push trigger
router.post('/send/push', requireRole(adminRoles), NotificationController.triggerPush);

module.exports = router;
