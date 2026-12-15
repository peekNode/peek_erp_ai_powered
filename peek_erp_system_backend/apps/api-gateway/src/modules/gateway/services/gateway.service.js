const { rpcRequest } = require('../../../messaging/rpc-client');
const { publishEvent } = require('../../../messaging/publisher');
const logger = require('../../../globals/logger');

async function handleRPC(pattern, payload, options = {}) {
  try {
    const result = await rpcRequest(pattern, payload, options);

    return {
      success: true,
      data: result,
    };
  } catch (err) {
    logger.error('Service RPC failed', {
      pattern,
      error: err.message,
    });

    return {
      success: false,
      error: 'Service unavailable',
    };
  }
}

async function handleEvent(eventName, payload, options = {}) {
  try {
    const success = await publishEvent(eventName, payload, options);

    return {
      success,
    };
  } catch (err) {
    logger.error('Service event failed', {
      event: eventName,
      error: err.message,
    });

    return {
      success: false,
    };
  }
}

module.exports = {
  handleRPC,
  handleEvent,
};
