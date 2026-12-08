const express = require('express');
const { getCacheMetrics } = require('../services/cacheService');
const { clinicEvents } = require('../events/clinicEvents');
const appointmentEvents = require('../events/appointmentEvents');

const router = express.Router();

// GET /api/v1/health
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: 'medislot-api',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// GET /api/v1/metrics
router.get('/metrics', (_req, res) => {
  res.json({
    success: true,
    cache: getCacheMetrics(),
    reminders: appointmentEvents.getStats(),
    events: clinicEvents.getStats(),
  });
});

module.exports = router;
