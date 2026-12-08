const express = require('express');
const mongoose = require('mongoose');
const { Appointment } = require('../models/Appointment');
const { Doctor } = require('../models/Doctor');
const { authGuard } = require('../middleware/authGuard');
const { authorize } = require('../middleware/authorize');
const { validateAppointment } = require('../middleware/validateAppointment');
const { calculateFee, APPOINTMENT_STATUSES, toMidnightUTC } = require('../utils/feeCalculator');
const { clinicEvents } = require('../events/clinicEvents');
const appointmentEvents = require('../events/appointmentEvents');

const router = express.Router();

// Strictly forward linear workflow: booked -> checked-in -> in-consultation -> completed
const ALLOWED_TRANSITIONS = {
  booked: ['checked-in'],
  'checked-in': ['in-consultation'],
  'in-consultation': ['completed'],
  completed: [],
  cancelled: [],
};

function generateAppointmentNo() {
  const randomDigits = Math.floor(100 + Math.random() * 900);
  return `MS-${Date.now()}${randomDigits}`;
}

function formatAppointmentResponse(doc) {
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    ...obj,
    doctorName: obj.doctorId?.name || 'Unknown Doctor',
    specialization: obj.doctorId?.specialization || '',
    patientName: obj.patientId?.name || '',
    patientPhone: obj.patientId?.phone || '',
  };
}

// GET /api/v1/appointments/my (logged-in patient's appointments)
router.get('/my', authGuard, authorize('patient'), async (req, res, next) => {
  try {
    const list = await Appointment.find({ patientId: req.user.id })
      .populate('doctorId', 'name specialization')
      .sort({ date: -1, timeSlot: 1 });

    return res.json({
      success: true,
      count: list.length,
      appointments: list.map(formatAppointmentResponse),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/appointments (doctor or admin view)
router.get('/', authGuard, authorize('doctor', 'admin'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.date) filter.date = toMidnightUTC(String(req.query.date));
    if (req.query.doctorId) filter.doctorId = String(req.query.doctorId);

    const list = await Appointment.find(filter)
      .populate('doctorId', 'name specialization consultationFee')
      .populate('patientId', 'name email phone')
      .sort({ date: 1, timeSlot: 1 });

    return res.json({
      success: true,
      count: list.length,
      appointments: list.map(formatAppointmentResponse),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/appointments (book an appointment — patient only, validated before DB call)
router.post('/', authGuard, authorize('patient'), validateAppointment, async (req, res, next) => {
  try {
    const { doctorId, date, timeSlot, visitType } = req.body;

    const doctor = await Doctor.findById(doctorId);
    if (!doctor || !doctor.isAvailable) {
      return res.status(400).json({
        success: false,
        message: !doctor
          ? 'Selected doctor was not found.'
          : `${doctor.name} is currently unavailable for bookings.`,
      });
    }

    const bookingDate = toMidnightUTC(date);

    // Explicit double-booking guard (in addition to MongoDB partial unique index)
    const existing = await Appointment.findOne({
      doctorId,
      date: bookingDate,
      timeSlot,
      status: { $ne: 'cancelled' },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Slot ${timeSlot} on ${date} for ${doctor.name} is already booked.`,
      });
    }

    const fee = calculateFee(doctor.consultationFee, visitType);
    const appointmentNo = generateAppointmentNo();

    const created = await Appointment.create({
      appointmentNo,
      patientId: req.user.id,
      doctorId,
      date: bookingDate,
      timeSlot,
      visitType,
      fee,
      status: 'booked',
    });

    const populated = await Appointment.findById(created._id)
      .populate('doctorId', 'name specialization consultationFee')
      .populate('patientId', 'name email phone');

    // Non-blocking background work via Node.js EventEmitter
    appointmentEvents.emit('appointment-booked', {
      appointmentNo: created.appointmentNo,
      doctorName: doctor.name,
      date: bookingDate.toISOString().slice(0, 10),
      timeSlot,
    });

    clinicEvents.emit('appointment:booked', {
      appointmentNo: created.appointmentNo,
      patientEmail: req.user.email,
      doctorName: doctor.name,
      visitType,
      fee,
      date,
      timeSlot,
    });

    return res.status(201).json({
      success: true,
      appointment: formatAppointmentResponse(populated),
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/appointments/:id/cancel (owner only — 403 if not the owner)
router.patch('/:id/cancel', authGuard, async (req, res, next) => {
  try {
    const identifier = req.params.id;
    const query = mongoose.Types.ObjectId.isValid(identifier)
      ? { $or: [{ appointmentNo: identifier }, { _id: identifier }] }
      : { appointmentNo: identifier };
    const appointment = await Appointment.findOne(query);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only the appointment owner can cancel this appointment.',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel an appointment in "${appointment.status}" state.`,
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate('doctorId', 'name specialization consultationFee')
      .populate('patientId', 'name email phone');

    clinicEvents.emit('appointment:cancelled', {
      appointmentNo: appointment.appointmentNo,
      cancelledBy: req.user.email,
    });

    return res.json({
      success: true,
      appointment: formatAppointmentResponse(populated),
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/v1/appointments/:id/status (doctor only)
router.patch(
  '/:id/status',
  authGuard,
  authorize('doctor'),
  async (req, res, next) => {
    try {
      const { status } = req.body;
      if (!status || !APPOINTMENT_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${APPOINTMENT_STATUSES.join(', ')}`,
        });
      }

      const identifier = req.params.id;
      const query = mongoose.Types.ObjectId.isValid(identifier)
        ? { $or: [{ appointmentNo: identifier }, { _id: identifier }] }
        : { appointmentNo: identifier };
      const appointment = await Appointment.findOne(query);

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: 'Appointment not found.',
        });
      }

      const previousStatus = appointment.status;
      const validNext = ALLOWED_TRANSITIONS[previousStatus] || [];
      if (!validNext.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status transition from "${previousStatus}" to "${status}". Allowed: ${
            validNext.length ? validNext.join(', ') : 'none'
          }`,
        });
      }

      appointment.status = status;
      await appointment.save();

      const populated = await Appointment.findById(appointment._id)
        .populate('doctorId', 'name specialization consultationFee')
        .populate('patientId', 'name email phone');

      clinicEvents.emit('appointment:statusChanged', {
        appointmentNo: appointment.appointmentNo,
        previousStatus,
        newStatus: status,
        updatedBy: req.user.email,
      });

      return res.json({
        success: true,
        appointment: formatAppointmentResponse(populated),
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
