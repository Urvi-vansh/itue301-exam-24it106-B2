process.env.USE_MEMORY_DB = 'true';

const assert = require('assert');
const http = require('http');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { seedIfEmpty } = require('../src/seed/seedData');

function request(baseUrl, path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    return {
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      data,
    };
  });
}

(async () => {
  let server;
  try {
    await connectDB();
    await seedIfEmpty();

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;
    console.log(`[Verify] Test server listening on ${baseUrl}`);

    // 1. Unauthenticated access must fail (authGuard)
    const unauth = await request(baseUrl, '/appointments/my');
    assert.strictEqual(unauth.status, 401, 'authGuard should return 401 without token');

    // 2. Register a new patient (tests Mongoose validation + bcrypt + JWT)
    const badReg = await request(baseUrl, '/auth/register', {
      method: 'POST',
      body: { name: 'Bad Phone', email: 'bad@test.com', password: 'Password123', phone: '123' },
    });
    assert.strictEqual(badReg.status, 400, 'Mongoose phone regex validation should reject 123');

    const reg = await request(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        name: 'Riya Verma',
        email: 'riya@medislot.in',
        password: 'Password123',
        phone: '9876501234',
        role: 'admin',
      },
    });
    assert.strictEqual(reg.status, 201);
    assert.strictEqual(reg.data.role, 'patient', 'Register must ignore client role and force patient');
    assert.ok(reg.data.token);
    const patientToken = reg.data.token;

    // 3. Login as seeded doctor & admin
    const docLogin = await request(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'doctor@medislot.in', password: 'Password123' },
    });
    assert.strictEqual(docLogin.status, 200);
    assert.strictEqual(docLogin.data.role, 'doctor');
    const doctorToken = docLogin.data.token;

    const adminLogin = await request(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'admin@medislot.in', password: 'Password123' },
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;

    // 4. Role authorization check (patient cannot access doctor appointments list or create doctor)
    const forbiddenDocRoute = await request(baseUrl, '/appointments', {
      token: patientToken,
    });
    assert.strictEqual(forbiddenDocRoute.status, 403, 'authorize should block patient on /appointments');

    // 5. Measured node-cache evidence on GET /doctors
    const missRes = await request(baseUrl, '/doctors');
    assert.strictEqual(missRes.status, 200);
    assert.strictEqual(missRes.data.cached, false);
    assert.strictEqual(missRes.headers['x-cache'], 'MISS');

    const hitRes = await request(baseUrl, '/doctors');
    assert.strictEqual(hitRes.status, 200);
    assert.strictEqual(hitRes.data.cached, true);
    assert.strictEqual(hitRes.headers['x-cache'], 'HIT');
    console.log(
      `[Verify] Cache evidence -> MISS: ${missRes.data.responseTimeMs} ms | HIT: ${hitRes.data.responseTimeMs} ms`
    );

    // 6. Fee calculation & booking + double-booking prevention
    const meera = missRes.data.doctors.find((d) => d.consultationFee === 500);
    assert.ok(meera, 'Seeded ₹500 doctor should exist');

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    // Invalid timeSlot validation
    const invalidSlot = await request(baseUrl, '/appointments', {
      method: 'POST',
      token: patientToken,
      body: {
        doctorId: meera._id,
        date: tomorrow,
        timeSlot: '15:00',
        visitType: 'video',
      },
    });
    assert.strictEqual(invalidSlot.status, 400, 'Mongoose enum should reject 15:00 timeSlot');

    // Valid video booking -> ₹500 * 0.8 = ₹400
    const book1 = await request(baseUrl, '/appointments', {
      method: 'POST',
      token: patientToken,
      body: {
        doctorId: meera._id,
        date: tomorrow,
        timeSlot: '10:00',
        visitType: 'video',
      },
    });
    assert.strictEqual(book1.status, 201);
    assert.strictEqual(book1.data.appointment.fee, 400, 'Video visit fee should be 80% of 500 = 400');

    // Double booking attempt -> 409 Conflict
    const doubleBook = await request(baseUrl, '/appointments', {
      method: 'POST',
      token: patientToken,
      body: {
        doctorId: meera._id,
        date: tomorrow,
        timeSlot: '10:00',
        visitType: 'in-person',
      },
    });
    assert.strictEqual(doubleBook.status, 409, 'Double-booking must be rejected with 409');

    // 7. Doctor updates status through visit workflow
    const apptNo = book1.data.appointment.appointmentNo;
    const step1 = await request(baseUrl, `/appointments/${apptNo}/status`, {
      method: 'PATCH',
      token: doctorToken,
      body: { status: 'checked-in' },
    });
    assert.strictEqual(step1.status, 200);
    assert.strictEqual(step1.data.appointment.status, 'checked-in');

    const step2 = await request(baseUrl, `/appointments/${apptNo}/status`, {
      method: 'PATCH',
      token: doctorToken,
      body: { status: 'in-consultation' },
    });
    assert.strictEqual(step2.status, 200);

    const step3 = await request(baseUrl, `/appointments/${apptNo}/status`, {
      method: 'PATCH',
      token: doctorToken,
      body: { status: 'completed' },
    });
    assert.strictEqual(step3.status, 200);

    // 8. Admin creates doctor -> invalidates cache
    const createDoc = await request(baseUrl, '/doctors', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Dr. Kabir Sen',
        specialization: 'Neurology',
        consultationFee: 1100,
        isAvailable: true,
      },
    });
    assert.strictEqual(createDoc.status, 201);

    const postInvalidate = await request(baseUrl, '/doctors');
    assert.strictEqual(postInvalidate.headers['x-cache'], 'MISS', 'Cache should invalidate after mutation');

    // 9. Wait briefly for EventEmitter async background listeners & verify metrics
    await new Promise((r) => setTimeout(r, 80));
    const metricsRes = await request(baseUrl, '/metrics');
    assert.strictEqual(metricsRes.status, 200);
    assert.ok(
      metricsRes.data.events.processedCount >= 4,
      `Expected >= 4 async events processed, got ${metricsRes.data.events.processedCount}`
    );
    console.log(
      `[Verify] EventEmitter evidence -> processedCount: ${metricsRes.data.events.processedCount}, cache hits: ${metricsRes.data.cache.hits}, misses: ${metricsRes.data.cache.misses}`
    );
    console.log('[Verify] ALL BACKEND CHECKS PASSED!');
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
  }
})();
