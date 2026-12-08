const express = require('express');
const { Doctor } = require('../models/Doctor');
const { Appointment } = require('../models/Appointment');
const { authGuard } = require('../middleware/authGuard');
const { authorize } = require('../middleware/authorize');
const { getCached, setCached, invalidatePrefix } = require('../services/cacheService');

const router = express.Router();

// GET /api/v1/doctors (cached with node-cache)
router.get('/', async (req, res, next) => {
  const start = process.hrtime.bigint();
  try {
    const availableOnly = req.query.available === 'true';
    const specialization = req.query.specialization ? String(req.query.specialization).trim() : '';
    const cacheKey = `doctors:avail=${availableOnly}:spec=${specialization.toLowerCase()}`;

    const cached = getCached(cacheKey);
    if (cached.hit) {
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
      res.set('X-Cache', 'HIT');
      res.set('X-Response-Time-Ms', elapsedMs.toFixed(3));
      return res.json({
        success: true,
        cached: true,
        responseTimeMs: Number(elapsedMs.toFixed(3)),
        count: cached.value.length,
        doctors: cached.value,
      });
    }

    const filter = {};
    if (availableOnly) filter.isAvailable = true;
    if (specialization) filter.specialization = new RegExp(`^${specialization}$`, 'i');

    const doctors = await Doctor.find(filter).sort({ name: 1 }).lean();
    const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
    setCached(cacheKey, doctors, elapsedMs);

    res.set('X-Cache', 'MISS');
    res.set('X-Response-Time-Ms', elapsedMs.toFixed(3));
    return res.json({
      success: true,
      cached: false,
      responseTimeMs: Number(elapsedMs.toFixed(3)),
      count: doctors.length,
      doctors,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/doctors/:id/booked-slots?date=YYYY-MM-DD
router.get('/:id/booked-slots', authGuard, async (req, res, next) => {
  try {
    const { date } = req.query;
    if (!date) {
      return res.status(400).json({
        success: false,
        message: 'Query parameter date (YYYY-MM-DD) is required.',
      });
    }

    const appointments = await Appointment.find({
      doctorId: req.params.id,
      date: String(date),
      status: { $in: ['booked', 'checked-in', 'in-consultation', 'completed'] },
    })
      .select('timeSlot -_id')
      .lean();

    return res.json({
      success: true,
      bookedSlots: appointments.map((a) => a.timeSlot),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/doctors (admin only)
router.post('/', authGuard, authorize('admin'), async (req, res, next) => {
  try {
    const { name, specialization, consultationFee, isAvailable } = req.body;
    const doctor = await Doctor.create({
      name,
      specialization,
      consultationFee,
      isAvailable: isAvailable !== undefined ? isAvailable : true,
    });

    invalidatePrefix('doctors:');
    return res.status(201).json({
      success: true,
      doctor,
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/doctors/:id/availability (doctor or admin)
router.patch(
  '/:id/availability',
  authGuard,
  authorize('doctor', 'admin'),
  async (req, res, next) => {
    try {
      const { isAvailable } = req.body;
      if (typeof isAvailable !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'isAvailable must be a boolean.',
        });
      }

      const doctor = await Doctor.findByIdAndUpdate(
        req.params.id,
        { isAvailable },
        { new: true, runValidators: true }
      );

      if (!doctor) {
        return res.status(404).json({
          success: false,
          message: 'Doctor not found.',
        });
      }

      invalidatePrefix('doctors:');
      return res.json({
        success: true,
        doctor,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
