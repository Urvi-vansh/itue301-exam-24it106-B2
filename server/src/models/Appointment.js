const mongoose = require('mongoose');
const { ALLOWED_TIME_SLOTS, VISIT_TYPES, APPOINTMENT_STATUSES } = require('../utils/feeCalculator');

const appointmentSchema = new mongoose.Schema(
  {
    appointmentNo: {
      type: String,
      required: [true, 'Appointment number is required'],
      unique: true,
      trim: true,
      match: [/^MS-\d{4,}$/, 'Appointment number must match format MS-XXXX'],
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient ID is required'],
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor ID is required'],
    },
    date: {
      type: String,
      required: [true, 'Appointment date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    timeSlot: {
      type: String,
      required: [true, 'Time slot is required'],
      enum: {
        values: ALLOWED_TIME_SLOTS,
        message: `Time slot must be one of: ${ALLOWED_TIME_SLOTS.join(', ')}`,
      },
    },
    visitType: {
      type: String,
      required: [true, 'Visit type is required'],
      enum: {
        values: VISIT_TYPES,
        message: 'Visit type must be in-person or video',
      },
    },
    fee: {
      type: Number,
      required: [true, 'Fee is required'],
      min: [80, 'Fee must be at least ₹80'],
      max: [10000, 'Fee cannot exceed ₹10,000'],
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: {
        values: APPOINTMENT_STATUSES,
        message: 'Invalid appointment status',
      },
      default: 'booked',
    },
  },
  { timestamps: true }
);

// Prevent double-booking the same doctor at the same date & timeSlot for active appointments
appointmentSchema.index(
  { doctorId: 1, date: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['booked', 'checked-in', 'in-consultation', 'completed'] },
    },
  }
);

const Appointment = mongoose.model('Appointment', appointmentSchema, 'Appointment');

module.exports = { Appointment };
