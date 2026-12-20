const express = require('express');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const path = require('path');

const gatewayGuard = require('./middlewares/gateway-guard.middleware');

const app = express();

app.use(helmet());
app.use(express.json());

// Setup Swagger UI
const swaggerDocument = YAML.load(path.join(__dirname, '../docs/swagger.yml'));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Apply gateway guard to block direct public requests
app.use(gatewayGuard);

// Mount new notification routes based on prompt (/api/notifications)
const notificationRoutes = require('./routes/notification.routes');
// I will mount them at both /api/notifications and the old /notif/api/v1/notifications
app.use('/api/v1/notifications', notificationRoutes);
app.use('/notif/api/v1/notifications', require('./modules/notifications/notifications.routes')); // Keep old for fallback

// Internal socket-emit endpoint — used by other services (core-business etc.) to push
// real-time events to connected clients without going through the full notification pipeline.
app.use('/internal/socket', require('./routes/socket.internal.routes'));
// Internal SMS endpoint (notify.lk), e.g. a receipt to a customer after a sale
app.use('/internal/sms', require('./routes/sms.internal.routes'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'notification', version: '2.0.0' });
});

// Generic Error Handler
app.use((err, req, res, _next) => {
  if (process.env.NODE_ENV === 'test') {
    console.error('[TEST_ERROR_DEBUG]', err);
  } else {
    console.error(err.stack);
  }
  res.status(err.statusCode || 500).json({
    status: 'error',
    message: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'test' ? err.stack : undefined,
  });
});

module.exports = app;
