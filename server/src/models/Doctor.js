const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Doctor name is required'],
      trim: true,
      minlength: [2, 'Doctor name must be at least 2 characters'],
      maxlength: [100, 'Doctor name cannot exceed 100 characters'],
    },
    specialization: {
      type: String,
      required: [true, 'Specialization is required'],
      trim: true,
      minlength: [2, 'Specialization must be at least 2 characters'],
      maxlength: [80, 'Specialization cannot exceed 80 characters'],
    },
    consultationFee: {
      type: Number,
      required: [true, 'Consultation fee is required'],
      min: [100, 'Consultation fee must be at least ₹100'],
      max: [10000, 'Consultation fee cannot exceed ₹10,000'],
    },
    isAvailable: {
      type: Boolean,
      required: [true, 'Availability flag is required'],
      default: true,
    },
  },
  { timestamps: true }
);

doctorSchema.index({ name: 1, specialization: 1 }, { unique: true });

const Doctor = mongoose.model('Doctor', doctorSchema, 'Doctor');

module.exports = { Doctor };
