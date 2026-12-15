// src/middlewares/context.middleware.js

function generateTraceId() {
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function safeJSONArrayParse(value) {
  if (!value || !value.trim()) return [];

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function freezeObject(obj) {
  Object.keys(obj).forEach((key) => {
    Object.defineProperty(obj, key, {
      value: obj[key],
      writable: false,
      configurable: false,
      enumerable: true,
    });
  });

  return Object.freeze(obj);
}

function contextMiddleware(req, res, next) {
  const headers = req.headers || {};

  const trace_id = headers['x-request-id'] || generateTraceId();

  const user_uuid = headers['x-user-uuid'] !== undefined ? headers['x-user-uuid'] : null;
  const business_uuid = headers['x-business-id'] !== undefined ? headers['x-business-id'] : null;
  const branch_uuid = headers['x-branch-id'] !== undefined ? headers['x-branch-id'] : null;

  const roles = safeJSONArrayParse(headers['x-user-roles']);
  const permissions = safeJSONArrayParse(headers['x-user-permissions']);

  const context = {
    trace_id,
    // snake_case (read by loadRbacContext and most services)
    user_uuid,
    business_uuid,
    branch_uuid,
    // camelCase aliases (used by settings controllers)
    userUuid: user_uuid,
    businessUuid: business_uuid,
    branchUuid: branch_uuid,
    roles,
    permissions,
    requested_at: new Date(),
  };

  req.context = freezeObject(context);

  next();
}

module.exports = contextMiddleware;
