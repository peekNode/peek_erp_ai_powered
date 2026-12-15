const NotificationService = require('../services/notification.service');
const ApiResponse = require('../utils/ApiResponse');

class NotificationController {
  // =========================
  // CORE DISPATCH APIs
  // =========================

  static async sendNotification(req, res, next) {
    try {
      const payload = req.validatedBody || req.body;
      const user = req.user;

      const result = await NotificationService.processAndSend(payload, user);

      return res
        .status(202)
        .json(ApiResponse.success(result, 'Notification accepted and dispatched for processing'));
    } catch (err) {
      next(err);
    }
  }

  static async retryNotification(req, res, next) {
    try {
      const { uuid } = req.params;

      const result = await NotificationService.retryFailedNotification(uuid);

      return res
        .status(202)
        .json(ApiResponse.success(result, 'Notification retry triggered successfully'));
    } catch (err) {
      next(err);
    }
  }

  // =========================
  // USER APIs
  // =========================

  static async getMyNotifications(req, res, next) {
    try {
      const userId = req.user?.sub || req.user?.uuid || req.user?.user_uuid;

      if (!userId) {
        return res.status(401).json(ApiResponse.error('User context not found in token', 401));
      }

      const data = await NotificationService.getUserNotifications(userId);

      return res
        .status(200)
        .json(ApiResponse.success(data, 'User notifications retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async markAllAsRead(req, res, next) {
    try {
      const userId = req.user?.sub || req.user?.uuid || req.user?.user_uuid;

      if (!userId) {
        return res.status(401).json(ApiResponse.error('User context not found in token', 401));
      }

      const result = await NotificationService.markAllAsRead(userId);

      return res.status(200).json(ApiResponse.success(result, 'All notifications marked as read'));
    } catch (err) {
      next(err);
    }
  }

  static async markAsRead(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user?.sub || req.user?.uuid || req.user?.user_uuid;

      if (!userId) {
        return res.status(401).json(ApiResponse.error('User context not found in token', 401));
      }

      const result = await NotificationService.markAsRead(id, userId);

      return res.status(200).json(ApiResponse.success(result, 'Notification marked as read'));
    } catch (err) {
      next(err);
    }
  }

  // =========================
  // ADMIN / EVENT APIs
  // =========================

  static async createEvent(req, res, next) {
    try {
      const payload = req.validatedBody || req.body;
      const user = req.user;

      const result = await NotificationService.createEvent(payload, user);

      return res.status(201).json(ApiResponse.success(result, 'Event created successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getEvent(req, res, next) {
    try {
      const { id } = req.params;

      const event = await NotificationService.getEventById(id);

      if (!event) {
        return res.status(404).json(ApiResponse.error('Event not found', 404));
      }

      return res.status(200).json(ApiResponse.success(event, 'Event retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  // =========================
  // CHANNEL TRIGGERS
  // =========================

  static async triggerSms(req, res, next) {
    try {
      const payload = req.body;

      const result = await NotificationService.triggerSms(payload);

      return res.status(202).json(ApiResponse.success(result, 'SMS notification triggered'));
    } catch (err) {
      next(err);
    }
  }

  static async triggerEmail(req, res, next) {
    try {
      const payload = req.body;

      const result = await NotificationService.triggerEmail(payload);

      return res.status(202).json(ApiResponse.success(result, 'Email notification triggered'));
    } catch (err) {
      next(err);
    }
  }

  static async triggerPush(req, res, next) {
    try {
      const payload = req.body;

      const result = await NotificationService.triggerPush(payload);

      return res.status(202).json(ApiResponse.success(result, 'Push notification triggered'));
    } catch (err) {
      next(err);
    }
  }

  // =========================
  // LOGS / AUDIT
  // =========================

  static async getLogs(req, res, next) {
    try {
      const filters = {
        status: req.query.status,
        target_id: req.query.target_id || req.query.user_uuid,
      };

      const logs = await NotificationService.getLogs(filters);

      return res
        .status(200)
        .json(ApiResponse.success(logs, 'Notification logs retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }

  static async getNotification(req, res, next) {
    try {
      const { uuid } = req.params;

      const notification = await NotificationService.getNotification(uuid);

      if (!notification) {
        return res.status(404).json(ApiResponse.error('Notification not found', 404));
      }

      return res
        .status(200)
        .json(ApiResponse.success(notification, 'Notification details retrieved successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = NotificationController;
