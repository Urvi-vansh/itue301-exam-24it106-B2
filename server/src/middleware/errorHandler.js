function errorHandler(err, _req, res, _next) {
  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: details[0] || 'Validation failed',
      errors: details,
    });
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const keys = Object.keys(err.keyPattern || {});
    if (keys.includes('doctorId') && keys.includes('date') && keys.includes('timeSlot')) {
      return res.status(409).json({
        success: false,
        message: 'This doctor and time slot is already booked for the selected date.',
      });
    }
    return res.status(409).json({
      success: false,
      message: `Duplicate value for ${keys.join(', ') || 'unique field'}.`,
    });
  }

  // Invalid ObjectId
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Invalid identifier format for ${err.path}.`,
    });
  }

  const status = err.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: err.message || 'Internal server error',
  });
}

module.exports = { errorHandler };
