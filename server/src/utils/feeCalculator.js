const ALLOWED_TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

const VISIT_TYPES = ['in-person', 'video'];

const APPOINTMENT_STATUSES = [
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
  'cancelled',
];

function calculateFee(consultationFee, visitType) {
  const baseFee = Number(consultationFee);
  if (Number.isNaN(baseFee) || baseFee < 0) {
    throw new Error('Invalid consultation fee');
  }
  if (visitType === 'video') {
    return Math.round(baseFee * 0.8);
  }
  return Math.round(baseFee);
}

function toMidnightUTC(dateInput) {
  if (dateInput instanceof Date) {
    const iso = dateInput.toISOString().slice(0, 10);
    return new Date(`${iso}T00:00:00.000Z`);
  }
  const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(String(dateInput || ''));
  if (!isoMatch) {
    throw new Error('Date must be in YYYY-MM-DD format');
  }
  return new Date(`${isoMatch[1]}T00:00:00.000Z`);
}

module.exports = {
  ALLOWED_TIME_SLOTS,
  VISIT_TYPES,
  APPOINTMENT_STATUSES,
  calculateFee,
  toMidnightUTC,
};
