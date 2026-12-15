const { createProxyMiddleware } = require('http-proxy-middleware');
const logger = require('../globals/logger');

/**
 * Creates a proxy middleware for a specific service.
 *
 * @param {string} target - The target service URL.
 * @param {object} options - Additional proxy options.
 * @returns {Function} Express middleware.
 */
function proxyMiddleware(target, options = {}) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite: options.pathRewrite || {},
    on: {
      proxyReq: (proxyReq, req, _res) => {
        const secret = process.env.GATEWAY_SECRET || 'default-secret';

        // Add gateway secret for downstream service verification
        proxyReq.setHeader('X-Gateway-Secret', secret);

        // Forward correlation and request IDs
        proxyReq.setHeader('X-Correlation-Id', req.correlationId || '');
        proxyReq.setHeader('X-Request-Id', req.requestId || '');

        // Forward authenticated user identity and RBAC data decoded from JWT
        if (req.user?.id) {
          proxyReq.setHeader('X-User-Uuid', req.user.id);
        }
        if (req.user?.roles) {
          proxyReq.setHeader('X-User-Roles', JSON.stringify(req.user.roles));
        }
        if (req.user?.permissions) {
          proxyReq.setHeader('X-User-Permissions', JSON.stringify(req.user.permissions));
        }

        // Explicitly forward tenant context headers sent by the frontend
        if (req.headers['x-business-id']) {
          proxyReq.setHeader('X-Business-Id', req.headers['x-business-id']);
        }
        if (req.headers['x-branch-id']) {
          proxyReq.setHeader('X-Branch-Id', req.headers['x-branch-id']);
        }

        // Re-stream the body if it was parsed by Express body-parser
        // fixRequestBody causes ERR_HTTP_HEADERS_SENT; manual re-streaming avoids this.
        // Re-send whenever the client sent a body, even "{}": the original
        // Content-Length is forwarded, so skipping the write left the upstream
        // service waiting forever for bytes that never came.
        const clientSentBody =
          Number(req.headers['content-length'] || 0) > 0 || Boolean(req.headers['transfer-encoding']);
        if (req.body !== undefined && clientSentBody) {
          const bodyData = JSON.stringify(req.body);
          proxyReq.setHeader('Content-Type', 'application/json');
          proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
          proxyReq.write(bodyData);
        }

        logger.info('➡️ Proxying request', {
          method: req.method,
          url: req.url,
          target,
          correlationId: req.correlationId,
        });
      },
      proxyRes: (proxyRes, req, _res) => {
        logger.info('✅ Proxy response received', {
          status: proxyRes.statusCode,
          url: req.url,
          correlationId: req.correlationId,
        });
      },
      error: (err, req, res) => {
        logger.error('❌ Proxy error', {
          error: err.message,
          url: req.url,
          target,
          correlationId: req.correlationId,
        });

        res.status(502).json({
          success: false,
          code: 'DOWNSTREAM_PROXY_ERROR',
          message: 'Service unavailable',
          details: { target },
        });
      },
    },
    ...options,
  });
}

module.exports = proxyMiddleware;
