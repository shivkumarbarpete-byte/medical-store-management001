const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const { generalLimiter } = require('./middlewares/rateLimit.middleware');
const { issueCsrfToken, verifyCsrf } = require('./middlewares/csrf.middleware');
const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware');
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const storeRoutes = require('./routes/store.routes');
const {
  settingsRouter,
  medicineRouter,
  supplierRouter,
} = require('./routes/catalog.routes');
const purchaseRoutes = require('./routes/purchase.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const billingRoutes = require('./routes/billing.routes');
const prescriptionRoutes = require('./routes/prescription.routes');
const { customerOrderRouter, storeOrderRouter } = require('./routes/order.routes');
const { storeDeliveryRouter, deliveryPersonRouter } = require('./routes/delivery.routes');

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api', generalLimiter);

app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/v1/csrf-token', issueCsrfToken);

// Enforce CSRF on all mutating /api/v1 routes
app.use('/api/v1', verifyCsrf);

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/stores', storeRoutes);
app.use('/api/v1/settings', settingsRouter);
app.use('/api/v1/medicines', medicineRouter);
app.use('/api/v1/suppliers', supplierRouter);
app.use('/api/v1/stores/:storeId/purchases', purchaseRoutes);
app.use('/api/v1/stores/:storeId', inventoryRoutes);
app.use('/api/v1/stores/:storeId', billingRoutes);
app.use('/api/v1/prescriptions', prescriptionRoutes);
app.use('/api/v1/orders', customerOrderRouter);
app.use('/api/v1/stores/:storeId/orders', storeOrderRouter);
app.use('/api/v1/stores/:storeId', storeDeliveryRouter);
app.use('/api/v1/deliveries', deliveryPersonRouter);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
