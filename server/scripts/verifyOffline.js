const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const { User } = require('../src/models/User');
const { Doctor } = require('../src/models/Doctor');
const { Appointment } = require('../src/models/Appointment');
const { calculateFee, ALLOWED_TIME_SLOTS } = require('../src/utils/feeCalculator');
const {
  getCached,
  setCached,
  invalidatePrefix,
  getCacheMetrics,
} = require('../src/services/cacheService');
const { clinicEvents } = require('../src/events/clinicEvents');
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

  const badAppt = new Appointment({
    appointmentNo: 'INVALID',
    patientId: new mongoose.Types.ObjectId(),
    doctorId: new mongoose.Types.ObjectId(),
    date: '08-12-2026',
    timeSlot: '14:00',
    visitType: 'phone',
    fee: 10,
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

  // 3. node-cache hit/miss & invalidation measurement
  const cacheKey = 'doctors:avail=false:spec=';
  const miss = getCached(cacheKey);
  assert.strictEqual(miss.hit, false);
  const sampleDoctors = [{ _id: '1', name: 'Dr. Meera Nair', consultationFee: 500 }];
  setCached(cacheKey, sampleDoctors, 12.4);
  const hit = getCached(cacheKey);
  assert.strictEqual(hit.hit, true);
  assert.strictEqual(hit.value.length, 1);
  invalidatePrefix('doctors:');
  assert.strictEqual(getCached(cacheKey).hit, false);
  const cacheMetrics = getCacheMetrics();
  assert.strictEqual(cacheMetrics.hits, 1);
  assert.strictEqual(cacheMetrics.misses, 2);

  // 4. Custom Node.js EventEmitter non-blocking background execution
  const beforeCount = clinicEvents.getStats().processedCount;
  const emitStart = process.hrtime.bigint();
  clinicEvents.emit('appointment:booked', {
    appointmentNo: 'MS-1099',
    patientEmail: 'test@medislot.in',
    doctorName: 'Dr. Meera Nair',
    visitType: 'video',
    fee: 400,
  });
  const emitSyncMs = Number(process.hrtime.bigint() - emitStart) / 1e6;
  assert.strictEqual(
    clinicEvents.getStats().processedCount,
    beforeCount,
    'Listener work must execute asynchronously without blocking caller'
  );
  await new Promise((r) => setTimeout(r, 40));
  assert.strictEqual(clinicEvents.getStats().processedCount, beforeCount + 1);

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
