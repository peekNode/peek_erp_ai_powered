const { v4: uuidv4 } = require('uuid');

function correlationMiddleware(req, res, next) {
  try {
    const incomingId = req.headers['x-correlation-id'];
    const incomingRequestId = req.headers['x-request-id'];

    req.correlationId = incomingId || uuidv4();
    req.requestId = incomingRequestId || uuidv4();

    res.setHeader('x-correlation-id', req.correlationId);
    res.setHeader('x-request-id', req.requestId);

    next();
  } catch (err) {
    req.correlationId = uuidv4(); // fallback
    req.requestId = uuidv4();
    next();
  }
}

module.exports = correlationMiddleware;
