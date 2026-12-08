const express = require('express');
const cors = require('cors');
const { requestLogger } = require('./middleware/requestLogger');
const { errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const metricsRoutes = require('./routes/metricsRoutes');

function createApp() {
  const app = express();

  app.use(
    cors({
      exposedHeaders: ['X-Cache', 'X-Response-Time-Ms'],
    })
  );
  app.use(express.json());
  app.use(requestLogger);

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/doctors', doctorRoutes);
  app.use('/api/v1/appointments', appointmentRoutes);
  app.use('/api/v1', metricsRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: 'API route not found',
    });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
