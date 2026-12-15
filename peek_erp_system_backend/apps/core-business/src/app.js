const express = require('express');
const helmet = require('helmet');

const gatewayGuard = require('./middlewares/gateway-guard.middleware');
const errorMiddleware = require('./middlewares/error.middleware');

const productRoutes = require('./modules/product/routes');
const inventoryRoutes = require('./modules/inventory/routes');
const salesRoutes = require('./modules/sales/routes');
const purchaseRoutes = require('./modules/purchase/routes');
const financeRoutes = require('./modules/finance/routes');
const customerRoutes = require('./modules/customer/routes');
const supplierRoutes = require('./modules/supplier/routes');
const analyticsRoutes = require('./modules/analytics/routes');
const installmentRoutes = require('./modules/installment/routes/installment.routes');
const reportsRoutes = require('./modules/reports/routes/reports.routes');
const intelligenceRoutes = require('./modules/intelligence/routes');

const app = express();

app.use(helmet());
app.use(express.json());

// Apply gateway guard
app.use(gatewayGuard);

// Core business API surface
app.use('/cb/api/v1/products', productRoutes);
app.use('/cb/api/v1/inventory', inventoryRoutes);
app.use('/cb/api/v1/sales', salesRoutes);
app.use('/cb/api/v1/purchases', purchaseRoutes);
app.use('/cb/api/v1/finance', financeRoutes);
app.use('/cb/api/v1/customers', customerRoutes);
app.use('/cb/api/v1', supplierRoutes);
app.use('/cb/api/v1/analytics', analyticsRoutes);
app.use('/cb/api/v1/installments', installmentRoutes);
app.use('/cb/api/v1/reports', reportsRoutes);
app.use('/cb/api/v1/ai', intelligenceRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'core-business' });
});

app.use(errorMiddleware);

module.exports = app;
