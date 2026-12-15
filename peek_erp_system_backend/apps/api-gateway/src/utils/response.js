function buildBaseMeta(req, meta = {}) {
  return {
    correlationId: req?.correlationId || null,
    requestId: req?.requestId || null,
    serviceName: 'api-gateway',
    ...meta,
  };
}

function success(res, req, data = null, meta = {}, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    meta: buildBaseMeta(req, meta),
  });
}

function accepted(res, req, message = 'Accepted', meta = {}) {
  return res.status(202).json({
    success: true,
    message,
    meta: buildBaseMeta(req, meta),
  });
}

function error(
  res,
  req,
  status = 500,
  message = 'Internal Server Error',
  meta = {},
  details = null,
) {
  return res.status(status).json({
    success: false,
    error: {
      code: meta.code || 'GATEWAY_ERROR',
      message,
      details,
    },
    meta: buildBaseMeta(req, meta),
  });
}

module.exports = { success, accepted, error };
