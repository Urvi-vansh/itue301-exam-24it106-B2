const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const { User } = require('../src/models/User');
const { Doctor } = require('../src/models/Doctor');
const { Appointment } = require('../src/models/Appointment');
const { calculateFee, ALLOWED_TIME_SLOTS, toMidnightUTC } = require('../src/utils/feeCalculator');
const { errorHandler } = require('../src/middleware/errorHandler');
const {
  DOCTORS_ALL_CACHE_KEY,
  getCached,
  setCached,
  deleteCacheKey,
  getCacheMetrics,
} = require('../src/services/cacheService');
const { clinicEvents } = require('../src/events/clinicEvents');
const appointmentEvents = require('../src/events/appointmentEvents');
require('../src/listeners/reminderListener');
const { createApp } = require('../src/app');
const { JWT_SECRET } = require('../src/middleware/authGuard');

async function run() {
  // 1. Mongoose schema-level validation checks
  assert.strictEqual(User.collection.collectionName, 'User');
  assert.strictEqual(Doctor.collection.collectionName, 'Doctor');
  assert.strictEqual(Appointment.collection.collectionName, 'Appointment');

  const badUser = new User({
    name: 'A',
    email: 'not-an-email',
    password: '123',
    phone: '999',
    role: 'superadmin',
  });
  const userErr = badUser.validateSync();
  assert.ok(userErr.errors.name, 'minlength check');
  assert.ok(userErr.errors.email, 'match check');
  assert.ok(userErr.errors.password, 'minlength check');
  assert.ok(userErr.errors.phone, '10-digit match check');
  assert.ok(userErr.errors.role, 'enum check');

  const goodUser = new User({
    name: 'Aarav Sharma',
    email: 'aarav@medislot.in',
    password: 'Password123',
    phone: '9876543210',
    role: 'patient',
  });
  assert.strictEqual(goodUser.validateSync(), undefined);

  const badDoc = new Doctor({ name: 'Dr', specialization: 'X', consultationFee: 50 });
  const docErr = badDoc.validateSync();
  assert.ok(docErr.errors.specialization);
  assert.ok(docErr.errors.consultationFee, 'min consultationFee check');

  const overMaxDoc = new Doctor({ name: 'Dr Max', specialization: 'Cardiology', consultationFee: 6000 });
  assert.ok(overMaxDoc.validateSync().errors.consultationFee, 'max 5000 consultationFee check');

  // Verify Appointment Date type, default visitType, compound indexes, and midnight UTC helper
  const midnight = toMidnightUTC('2026-12-09');
  assert.strictEqual(midnight.toISOString(), '2026-12-09T00:00:00.000Z');
  const defaultAppt = new Appointment({
    appointmentNo: `MS-${Date.now()}123`,
    patientId: new mongoose.Types.ObjectId(),
    doctorId: new mongoose.Types.ObjectId(),
    date: midnight,
    timeSlot: '09:00',
    fee: 500,
  });
  assert.strictEqual(defaultAppt.visitType, 'in-person');
  assert.strictEqual(defaultAppt.status, 'booked');
  assert.strictEqual(defaultAppt.validateSync(), undefined);

  const apptIndexes = Appointment.schema.indexes().map(([fields]) => Object.keys(fields).join(','));
  assert.ok(apptIndexes.includes('doctorId,date,timeSlot'), 'Missing doctorId+date+timeSlot index');
  assert.ok(apptIndexes.includes('patientId,date'), 'Missing patientId+date index');

  // Verify errorHandler mapping: ValidationError -> 400, 11000 -> 409, CastError -> 400
  const makeMockRes = () => {
    const out = { statusCode: 0, body: null };
    return {
      out,
      status(code) {
        out.statusCode = code;
        return this;
      },
      json(payload) {
        out.body = payload;
        return this;
      },
    };
  };
  const rVal = makeMockRes();
  errorHandler(badUser.validateSync(), {}, rVal, () => {});
  assert.strictEqual(rVal.out.statusCode, 400);
  assert.ok(Array.isArray(rVal.out.body.errors) && rVal.out.body.errors.length > 0);

  const rDup = makeMockRes();
  errorHandler({ code: 11000, keyPattern: { email: 1 } }, {}, rDup, () => {});
  assert.strictEqual(rDup.out.statusCode, 409);

  const rCast = makeMockRes();
  errorHandler({ name: 'CastError', path: '_id' }, {}, rCast, () => {});
  assert.strictEqual(rCast.out.statusCode, 400);

  const badAppt = new Appointment({
    appointmentNo: 'INVALID',
    patientId: new mongoose.Types.ObjectId(),
    doctorId: new mongoose.Types.ObjectId(),
    date: 'not-a-date',
    timeSlot: '14:00',
    visitType: 'phone',
    fee: -5,
    status: 'unknown',
  });
  const apptErr = badAppt.validateSync();
  assert.ok(apptErr.errors.appointmentNo);
  assert.ok(apptErr.errors.date);
  assert.ok(apptErr.errors.timeSlot);
  assert.ok(apptErr.errors.visitType);
  assert.ok(apptErr.errors.fee);
  assert.ok(apptErr.errors.status);

  // 2. Fee rule & allowed time slots
  assert.strictEqual(calculateFee(500, 'in-person'), 500);
  assert.strictEqual(calculateFee(500, 'video'), 400);
  assert.strictEqual(calculateFee(655, 'video'), 524);
  assert.deepStrictEqual(ALLOWED_TIME_SLOTS, [
    '09:00',
    '09:30',
    '10:00',
    '10:30',
    '11:00',
    '11:30',
    '12:00',
    '12:30',
  ]);

  // 3. node-cache hit/miss & single-key doctors:all invalidation measurement
  assert.strictEqual(DOCTORS_ALL_CACHE_KEY, 'doctors:all');
  const cacheKey = DOCTORS_ALL_CACHE_KEY;
  const miss = getCached(cacheKey);
  assert.strictEqual(miss.hit, false);
  const sampleDoctors = [{ _id: '1', name: 'Dr. Meera Nair', consultationFee: 500 }];
  setCached(cacheKey, sampleDoctors, 12.4);
  const hit = getCached(cacheKey);
  assert.strictEqual(hit.hit, true);
  assert.strictEqual(hit.value.length, 1);
  deleteCacheKey(cacheKey);
  assert.strictEqual(getCached(cacheKey).hit, false);
  const cacheMetrics = getCacheMetrics();
  assert.strictEqual(cacheMetrics.hits, 1);
  assert.strictEqual(cacheMetrics.misses, 2);

  // 4. Custom Node.js EventEmitter non-blocking background execution (appointmentEvents + reminderListener)
  const beforeCount = clinicEvents.getStats().processedCount;
  const beforeReminders = appointmentEvents.getStats().processedCount;
  const emitStart = process.hrtime.bigint();
  clinicEvents.emit('appointment:booked', {
    appointmentNo: 'MS-1099',
    patientEmail: 'test@medislot.in',
    doctorName: 'Dr. Meera Nair',
    visitType: 'video',
    fee: 400,
  });
  appointmentEvents.emit('appointment-booked', {
    appointmentNo: 'MS-1099',
    doctorName: 'Dr. Meera Nair',
    date: '2026-12-10',
    timeSlot: '09:00',
  });
  // Error case inside listener must be caught without crashing the process
  appointmentEvents.emit('appointment-booked', {});
  const emitSyncMs = Number(process.hrtime.bigint() - emitStart) / 1e6;
  assert.strictEqual(
    clinicEvents.getStats().processedCount,
    beforeCount,
    'Listener work must execute asynchronously without blocking caller'
  );
  assert.strictEqual(appointmentEvents.getStats().processedCount, beforeReminders);
  await new Promise((r) => setTimeout(r, 2150));
  assert.strictEqual(clinicEvents.getStats().processedCount, beforeCount + 1);
  assert.strictEqual(appointmentEvents.getStats().processedCount, beforeReminders + 1);

  // 5. Express middleware (requestLogger, authGuard, authorize) via real HTTP
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.strictEqual(healthRes.status, 200);

    const noTokenRes = await fetch(`${baseUrl}/appointments/my`);
    assert.strictEqual(noTokenRes.status, 401);

    const patientToken = jwt.sign(
      { id: new mongoose.Types.ObjectId().toString(), email: 'p@m.in', role: 'patient', name: 'P' },
      JWT_SECRET
    );
    const forbiddenRes = await fetch(`${baseUrl}/appointments`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    assert.strictEqual(forbiddenRes.status, 403);

    // validateAppointment middleware checks (before any DB call)
    const invalidObjIdRes = await fetch(`${baseUrl}/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        doctorId: 'not-an-object-id',
        date: '2099-01-01',
        timeSlot: '09:00',
        visitType: 'video',
      }),
    });
    assert.strictEqual(invalidObjIdRes.status, 400);

    const pastDateRes = await fetch(`${baseUrl}/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        doctorId: new mongoose.Types.ObjectId().toString(),
        date: '2020-01-01',
        timeSlot: '09:00',
        visitType: 'video',
      }),
    });
    assert.strictEqual(pastDateRes.status, 400);

    // 404 handler returns { success: false, message } with no stack trace
    const notFoundRes = await fetch(`${baseUrl}/unknown-route`);
    const notFoundData = await notFoundRes.json();
    assert.strictEqual(notFoundRes.status, 404);
    assert.strictEqual(notFoundData.success, false);
    assert.strictEqual(notFoundData.stack, undefined);

    const metricsRes = await fetch(`${baseUrl}/metrics`);
    const metricsData = await metricsRes.json();
    assert.strictEqual(metricsRes.status, 200);
    assert.ok(metricsData.events.processedCount >= 1);

    console.log(
      `[VerifyOffline] Passed! emitSyncMs=${emitSyncMs.toFixed(3)}ms, cacheHits=${cacheMetrics.hits}, asyncEvents=${metricsData.events.processedCount}`
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
