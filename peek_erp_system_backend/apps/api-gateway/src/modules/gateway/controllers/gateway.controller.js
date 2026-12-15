const gatewayService = require('../services/gateway.service');
const response = require('../../../utils/response');

async function customRPCHandler(req, res) {
  const result = await gatewayService.handleRPC(
    'custom.pattern',
    {
      body: req.body,
      user: req.user,
    },
    {
      correlationId: req.correlationId,
    },
  );

  if (!result.success) {
    return response.error(res, req, 502, result.error, {
      code: 'CUSTOM_RPC_ERROR',
    });
  }

  return response.success(res, req, result.data);
}

async function customEventHandler(req, res) {
  const result = await gatewayService.handleEvent(
    'custom.event',
    {
      body: req.body,
      user: req.user,
    },
    {
      correlationId: req.correlationId,
    },
  );

  if (!result.success) {
    return response.error(res, req, 502, 'Event failed', {
      code: 'CUSTOM_EVENT_ERROR',
    });
  }

  return response.accepted(res, req, 'Event sent');
}

module.exports = {
  customRPCHandler,
  customEventHandler,
};
