const { User } = require('../models/User');
const { Doctor } = require('../models/Doctor');
const { Appointment } = require('../models/Appointment');
const { calculateFee, toMidnightUTC } = require('../utils/feeCalculator');
const { invalidatePrefix } = require('../services/cacheService');

async function seedIfEmpty() {
  const userCount = await User.countDocuments();
  const doctorCount = await Doctor.countDocuments();

  if (userCount > 0 && doctorCount > 0) {
    return { seeded: false };
  }

  let patient = await User.findOne({ email: 'patient@medislot.in' });
  if (!patient) {
    patient = await User.create({
      name: 'Aarav Sharma',
      email: 'patient@medislot.in',
      password: 'Password123',
      phone: '9876543210',
      role: 'patient',
    });
  }

  let doctorUser = await User.findOne({ email: 'doctor@medislot.in' });
  if (!doctorUser) {
    doctorUser = await User.create({
      name: 'Dr. Meera Nair',
      email: 'doctor@medislot.in',
      password: 'Password123',
      phone: '9876543211',
      role: 'doctor',
    });
  }

  let adminUser = await User.findOne({ email: 'admin@medislot.in' });
  if (!adminUser) {
    adminUser = await User.create({
      name: 'Clinic Admin',
      email: 'admin@medislot.in',
      password: 'Password123',
      phone: '9876543212',
      role: 'admin',
    });
  }

  const seedDoctors = [
    {
      name: 'Dr. Meera Nair',
      specialization: 'General Medicine',
      consultationFee: 500,
      isAvailable: true,
    },
    {
      name: 'Dr. Rohan Kulkarni',
      specialization: 'Cardiology',
      consultationFee: 900,
      isAvailable: true,
    },
    {
      name: 'Dr. Ananya Deshmukh',
      specialization: 'Dermatology',
      consultationFee: 650,
      isAvailable: true,
    },
    {
      name: 'Dr. Vikram Patel',
      specialization: 'Orthopedics',
      consultationFee: 750,
      isAvailable: true,
    },
    {
      name: 'Dr. Sneha Iyer',
      specialization: 'Pediatrics',
      consultationFee: 550,
      isAvailable: false,
    },
  ];

  const doctors = [];
  for (const docData of seedDoctors) {
    let doc = await Doctor.findOne({ name: docData.name, specialization: docData.specialization });
    if (!doc) {
      doc = await Doctor.create(docData);
    }
    doctors.push(doc);
  }

  const apptCount = await Appointment.countDocuments();
  if (apptCount === 0 && doctors.length >= 3) {
    const today = toMidnightUTC(new Date());
    await Appointment.create([
      {
        appointmentNo: 'MS-1001',
        patientId: patient._id,
        doctorId: doctors[0]._id,
        date: today,
        timeSlot: '09:00',
        visitType: 'video',
        fee: calculateFee(doctors[0].consultationFee, 'video'),
        status: 'booked',
      },
      {
        appointmentNo: 'MS-1002',
        patientId: patient._id,
        doctorId: doctors[1]._id,
        date: today,
        timeSlot: '10:30',
        visitType: 'in-person',
        fee: calculateFee(doctors[1].consultationFee, 'in-person'),
        status: 'checked-in',
      },
      {
        appointmentNo: 'MS-1003',
        patientId: patient._id,
        doctorId: doctors[2]._id,
        date: today,
        timeSlot: '11:30',
        visitType: 'in-person',
        fee: calculateFee(doctors[2].consultationFee, 'in-person'),
        status: 'completed',
      },
    ]);
  }

  invalidatePrefix('doctors:');
  return { seeded: true };
}

module.exports = { seedIfEmpty };
