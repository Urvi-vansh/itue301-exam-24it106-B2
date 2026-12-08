const mongoose = require('mongoose');
const { ALLOWED_TIME_SLOTS, VISIT_TYPES } = require('../utils/feeCalculator');

function isValidFutureOrTodayDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { valid: false, reason: 'date must be in YYYY-MM-DD format.' };
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return { valid: false, reason: 'date is not a valid calendar date.' };
  }

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  if (dateStr < todayStr) {
    return { valid: false, reason: 'date cannot be in the past.' };
  }

  return { valid: true };
}

function validateAppointment(req, res, next) {
  const { doctorId, date, timeSlot, visitType } = req.body || {};

  if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
    return res.status(400).json({
      success: false,
      message: 'Valid doctorId (MongoDB ObjectId) is required.',
    });
  }

  const dateCheck = isValidFutureOrTodayDate(date);
  if (!dateCheck.valid) {
    return res.status(400).json({
      success: false,
      message: dateCheck.reason,
    });
  }

  if (!timeSlot || !ALLOWED_TIME_SLOTS.includes(timeSlot)) {
    return res.status(400).json({
      success: false,
      message: `timeSlot must be one of: ${ALLOWED_TIME_SLOTS.join(', ')}.`,
    });
  }

  if (!visitType || !VISIT_TYPES.includes(visitType)) {
    return res.status(400).json({
      success: false,
      message: `visitType must be one of: ${VISIT_TYPES.join(', ')}.`,
    });
  }

  return next();
}

module.exports = { validateAppointment };
