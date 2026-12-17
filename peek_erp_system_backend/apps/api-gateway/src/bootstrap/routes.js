const routesConfig = require('../config/routes');
const rpcMiddleware = require('../middlewares/rpc.middleware');
const eventMiddleware = require('../middlewares/event.middleware');
const createRateLimiter = require('../middlewares/rate-limit.middleware');
const logger = require('../globals/logger');
const swaggerUi = require('swagger-ui-express');
const response = require('../utils/response');
const { generateOpenAPI } = require('../utils/openapi-aggregator');
const { createProxyMiddleware } = require('http-proxy-middleware');
const businessAccessGuard = require('../middlewares/business-access.middleware');

// Requests to core-business are business operations: membership, branch scope and
// permissions are enforced at the gateway (core-business trusts forwarded headers).
const CORE_BUSINESS_URL = process.env.CORE_BUSINESS_URL || 'http://localhost:7002';
const guardBusinessAccess = businessAccessGuard();

function ensureAuthenticated(req, res, next) {
  if (req.user) return next();
  return response.error(res, req, 401, 'Authentication required', {
    code: 'AUTH_REQUIRED',
  });
}

function enforceRoles(roles = []) {
  return (req, res, next) => {
    if (!roles.length) return next();
    const userRoles = req.user?.roles || [];
    const hasRole = roles.some((role) => userRoles.includes(role));
    if (hasRole) return next();

    return response.error(res, req, 403, 'Insufficient permissions', {
      code: 'FORBIDDEN',
    });
  };
}

function initRoutes(app) {
  const wsProxies = [];
  try {
    routesConfig.forEach((route) => {
      try {
        const { path, method = 'get', public: isPublic = false, rateLimit, roles = [] } = route;

        if (!path) throw new Error('Missing route path');

        const handlers = [];

        // 🔐 Enforce auth for protected routes
        if (!isPublic) {
          handlers.push(ensureAuthenticated);
          handlers.push(enforceRoles(roles));
          if (route.proxy?.target === CORE_BUSINESS_URL) handlers.push(guardBusinessAccess);
        }

        // 🚦 Rate limit (per route)
        if (rateLimit) {
          handlers.push(createRateLimiter(rateLimit));
        }

        // 🔥 EVENT takes priority (async)
        if (route.event) {
          handlers.push(eventMiddleware(route));
        }

        // 🔥 RPC (sync)
        if (route.rpc) {
          handlers.push(rpcMiddleware(route));
        }

        // 🔥 PROXY (sync)
        if (route.proxy) {
          const proxyMiddlewareOpts = {
            target: route.proxy.target,
            changeOrigin: true,
            pathRewrite: route.proxy.pathRewrite,
            ws: route.ws || false,
            on: {
              proxyReq: (proxyReq, req, _res) => {
                // 🔐 Add gateway secret for validation in downstream service
                proxyReq.setHeader(
                  'x-gateway-secret',
                  process.env.GATEWAY_SECRET || 'peek-erp-gateway-secret-2025',
                );

                // 👤 Forward user context to downstream services
                if (req.user) {
                  proxyReq.setHeader('x-user-uuid', req.user.id || '');
                  proxyReq.setHeader('x-user-roles', JSON.stringify(req.user.roles || []));
                  proxyReq.setHeader(
                    'x-user-permissions',
                    JSON.stringify(req.user.permissions || []),
                  );
                }

                // 🏢 Forward tenant context headers (business & branch)
                if (req.headers['x-business-id']) {
                  proxyReq.setHeader('x-business-id', req.headers['x-business-id']);
                }
                if (req.headers['x-branch-id']) {
                  proxyReq.setHeader('x-branch-id', req.headers['x-branch-id']);
                }

                // 📦 Fix: Re-stream the parsed body because express.json() consumed the original stream
                // Re-send whenever the client sent a body, even "{}": the original
                // Content-Length is forwarded, so skipping the write left the upstream
                // service waiting forever for bytes that never came.
                const clientSentBody =
                  Number(req.headers['content-length'] || 0) > 0 || Boolean(req.headers['transfer-encoding']);
                if (req.body !== undefined && clientSentBody) {
                  const bodyData = req.rawBody || JSON.stringify(req.body);
                  proxyReq.setHeader('Content-Type', 'application/json');
                  proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
                  proxyReq.write(bodyData);
                }
              },
              error: (err, req, res) => {
                logger.error('❌ Proxy error', {
                  path: req.path,
                  error: err.message,
                  correlationId: req.correlationId,
                });
                return response.error(res, req, 502, 'Service unavailable via proxy', {
                  code: 'PROXY_ERROR',
                  detail: err.message,
                });
              },
            },
          };

          const proxyInstance = createProxyMiddleware(proxyMiddlewareOpts);
          if (route.ws) {
            wsProxies.push(proxyInstance);
          }
          handlers.push(proxyInstance);
        }

        if (!route.rpc && !route.event && !route.proxy) {
          throw new Error('Route must have rpc, event or proxy defined');
        }

        app[method.toLowerCase()](path, ...handlers);

        logger.info('✅ Route registered', {
          method: method.toUpperCase(),
          path,
          type: route.rpc ? 'RPC' : route.event ? 'EVENT' : 'PROXY',
        });
      } catch (err) {
        logger.error('❌ Route registration failed', {
          error: err.message,
          route,
        });
      }
    });

    app.get('/docs.json', async (req, res, next) => {
      try {
        const spec = await generateOpenAPI();
        return res.status(200).json(spec);
      } catch (err) {
        return next(err);
      }
    });

    app.use('/docs', swaggerUi.serve, async (req, res, next) => {
      try {
        const spec = await generateOpenAPI();
        return swaggerUi.setup(spec)(req, res, next);
      } catch (err) {
        return next(err);
      }
    });

    // ❤️ Health check
    app.get('/health', (req, res) => {
      res.status(200).json({
        status: 'OK',
        service: 'api-gateway',
        timestamp: new Date().toISOString(),
      });
    });

    logger.info('🚀 Routes initialized successfully');
    return wsProxies;
  } catch (err) {
    logger.error('❌ Routes initialization failed', {
      error: err.message,
    });
    return wsProxies;
  }
}

module.exports = { initRoutes };
