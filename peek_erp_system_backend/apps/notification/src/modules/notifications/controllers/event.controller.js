const EventDispatcherService = require('../services/eventDispatcher.service');
const ApiError = require('../../../utils/ApiError');
const ApiResponse = require('../../../utils/ApiResponse');

class EventController {
  /**
   * Endpoint to ingest a new event from other microservices or systems.
   * Body requires:
   * - payload: { event_type, context, actor_id, actor_type, template_id }
   * - channels: Array of strings ('email', 'sms', 'push')
   * - targets: { email_to, phone_number, push_user_id, push_role_uuid, is_global_push }
   */
  static async ingestEvent(req, res, next) {
    try {
      const { payload, channels, targets } = req.body;

      if (!payload || !channels || !targets) {
        throw ApiError.badRequest('payload, channels, and targets are required');
      }

      if (!Array.isArray(channels)) {
        throw ApiError.badRequest('channels must be an array');
      }

      // We optionally enrich the payload.actor_id with the incoming request context user
      if (req.context && req.context.user_uuid && !payload.actor_id) {
        payload.actor_id = req.context.user_uuid;
      }

      // Fire and forget, or wait for response based on system needs. Here we await for explicit confirmation.
      const dispatchResults = await EventDispatcherService.dispatch(payload, channels, targets);

      return res
        .status(202)
        .json(ApiResponse.success(dispatchResults, 'Event accepted and dispatched successfully'));
    } catch (err) {
      next(err);
    }
  }
}

module.exports = EventController;
