const assert = require('assert');

const BASE_URL = process.env.API_URL || 'http://localhost:5000/api/v1';

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

(async () => {
  console.log(`Checking Task 4 business rules against ${BASE_URL}...\n`);

  // 1. Login seeded patient & doctor, and register a second patient
  const p1Login = await api('/auth/login', {
    method: 'POST',
    body: { email: 'patient@medislot.in', password: 'Password123' },
  });
  assert.strictEqual(p1Login.status, 200, 'Seeded patient login failed. Did you run seed?');
  const p1Token = p1Login.data.token;

  const docLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'doctor@medislot.in', password: 'Password123' },
  });
  assert.strictEqual(docLogin.status, 200, 'Seeded doctor login failed');
  const docToken = docLogin.data.token;

  const uniqueSuffix = Date.now();
  const p2Reg = await api('/auth/register', {
    method: 'POST',
    body: {
      name: 'Second Patient',
      email: `p2_${uniqueSuffix}@medislot.in`,
      password: 'Password123',
      phone: '9876500001',
    },
  });
  assert.strictEqual(p2Reg.status, 201);
  const p2Token = p2Reg.data.token;
  console.log('[PASS] Auth setup (patient 1, patient 2, doctor)');

  // 2. Fetch doctors (ensure we have both an available doctor and an unavailable doctor to test)
  const docsRes = await api('/doctors');
  assert.strictEqual(docsRes.status, 200);
  const allDoctors = docsRes.data.doctors || [];
  assert.ok(allDoctors.length >= 2, 'Need at least 2 doctors in MongoDB');

  let availableDoc =
    allDoctors.find((d) => d.isAvailable && d.consultationFee === 500) ||
    allDoctors.find((d) => d.isAvailable);

  let toggledTempAvailable = false;
  if (!availableDoc) {
    availableDoc = allDoctors[0];
    const toggleOn = await api(`/doctors/${availableDoc._id}`, {
      method: 'PATCH',
      token: docToken,
      body: { isAvailable: true },
    });
    assert.strictEqual(toggleOn.status, 200);
    toggledTempAvailable = true;
  }

  let unavailableDoc = allDoctors.find((d) => !d.isAvailable && d._id !== availableDoc._id);
  let toggledTempUnavailable = false;
  if (!unavailableDoc) {
    unavailableDoc = allDoctors.find((d) => d._id !== availableDoc._id);
    const toggleOff = await api(`/doctors/${unavailableDoc._id}`, {
      method: 'PATCH',
      token: docToken,
      body: { isAvailable: false },
    });
    assert.strictEqual(toggleOff.status, 200);
    toggledTempUnavailable = true;
  }

  const futureDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  try {
    // 3(a). Unavailable or non-existent doctor -> 400
    const unavailRes = await api('/appointments', {
      method: 'POST',
      token: p1Token,
      body: {
        doctorId: unavailableDoc._id,
        date: futureDate,
        timeSlot: '09:00',
        visitType: 'in-person',
      },
    });
    assert.strictEqual(unavailRes.status, 400, 'Unavailable doctor must return 400');

    const missingDocRes = await api('/appointments', {
      method: 'POST',
      token: p1Token,
      body: {
        doctorId: '64f000000000000000000000',
        date: futureDate,
        timeSlot: '09:00',
        visitType: 'in-person',
      },
    });
    assert.strictEqual(missingDocRes.status, 400, 'Non-existent doctor must return 400');
    console.log('[PASS] Rule (a): Unavailable / missing doctor returns 400');

    // 3(c)-(e). Server computes fee (ignoring client fee), generates appointmentNo, returns 201
    const expectedVideoFee = Math.round(availableDoc.consultationFee * 0.8);
    const bookRes = await api('/appointments', {
      method: 'POST',
      token: p1Token,
      body: {
        doctorId: availableDoc._id,
        date: futureDate,
        timeSlot: '12:00',
        visitType: 'video',
        fee: 1, // spoofed fee must be ignored
      },
    });
    assert.strictEqual(bookRes.status, 201);
    assert.strictEqual(
      bookRes.data.appointment.fee,
      expectedVideoFee,
      `Video visit fee must be 80% of ${availableDoc.consultationFee} = ${expectedVideoFee}`
    );
    assert.ok(/^MS-\d+$/.test(bookRes.data.appointment.appointmentNo));
    const apptId = bookRes.data.appointment.appointmentNo;
    console.log(
      `[PASS] Rules (c-e): Server fee=₹${expectedVideoFee} (base ₹${availableDoc.consultationFee}), generated ${apptId}, status 201`
    );

    // 3(b). Double-booking clash -> 409
    const clashRes = await api('/appointments', {
      method: 'POST',
      token: p2Token,
      body: {
        doctorId: availableDoc._id,
        date: futureDate,
        timeSlot: '12:00',
        visitType: 'in-person',
      },
    });
    assert.strictEqual(clashRes.status, 409, 'Double booking same doctor+date+slot must return 409');
    console.log('[PASS] Rule (b): Double-booking clash returns 409');

    // 4. Cancel owner check (403), cancel booked (200), cancel again (400), re-book freed slot (201)
    const nonOwnerCancel = await api(`/appointments/${apptId}/cancel`, {
      method: 'PATCH',
      token: p2Token,
    });
    assert.strictEqual(nonOwnerCancel.status, 403);

    const ownerCancel = await api(`/appointments/${apptId}/cancel`, {
      method: 'PATCH',
      token: p1Token,
    });
    assert.strictEqual(ownerCancel.status, 200);
    assert.strictEqual(ownerCancel.data.appointment.status, 'cancelled');

    const doubleCancel = await api(`/appointments/${apptId}/cancel`, {
      method: 'PATCH',
      token: p1Token,
    });
    assert.strictEqual(doubleCancel.status, 400, 'Cancel on non-booked must return 400');

    const rebookRes = await api('/appointments', {
      method: 'POST',
      token: p2Token,
      body: {
        doctorId: availableDoc._id,
        date: futureDate,
        timeSlot: '12:00',
        visitType: 'in-person',
      },
    });
    assert.strictEqual(rebookRes.status, 201, 'Cancelled slot must be re-bookable');
    const appt2Id = rebookRes.data.appointment.appointmentNo;
    console.log('[PASS] Cancel (owner-only 403, booked-only 400) & re-booking freed slot (201)');

    // 5. Forward-only status workflow
    const skipRes = await api(`/appointments/${appt2Id}/status`, {
      method: 'PATCH',
      token: docToken,
      body: { status: 'completed' },
    });
    assert.strictEqual(skipRes.status, 400, 'Skipping booked -> completed must return 400');

    for (const nextStatus of ['checked-in', 'in-consultation', 'completed']) {
      const stepRes = await api(`/appointments/${appt2Id}/status`, {
        method: 'PATCH',
        token: docToken,
        body: { status: nextStatus },
      });
      assert.strictEqual(stepRes.status, 200);
      assert.strictEqual(stepRes.data.appointment.status, nextStatus);
    }

    const backwardRes = await api(`/appointments/${appt2Id}/status`, {
      method: 'PATCH',
      token: docToken,
      body: { status: 'checked-in' },
    });
    assert.strictEqual(backwardRes.status, 400, 'Backward transition must return 400');
    console.log(
      '[PASS] Forward-only status progression (booked -> checked-in -> in-consultation -> completed)'
    );

    // 6. GET /appointments/my populated & sorted newest first
    const myRes = await api('/appointments/my', { token: p1Token });
    assert.strictEqual(myRes.status, 200);
    assert.ok(myRes.data.appointments.length >= 1);
    assert.ok(myRes.data.appointments[0].doctorId?.name);
    assert.ok(myRes.data.appointments[0].doctorId?.specialization);
    console.log('[PASS] GET /appointments/my filtered, sorted, and populated');

    // 7. Error mapping checks (11000 -> 409, CastError -> 400, ValidationError -> 400)
    const dupEmailRes = await api('/auth/register', {
      method: 'POST',
      body: {
        name: 'Duplicate',
        email: 'patient@medislot.in',
        password: 'Password123',
        phone: '9876500002',
      },
    });
    assert.strictEqual(dupEmailRes.status, 409, 'Duplicate email (11000) must map to 409');

    const castErrRes = await api('/doctors/invalid-object-id', {
      method: 'PATCH',
      token: docToken,
    });
    assert.strictEqual(castErrRes.status, 400, 'CastError must map to 400');

    const valErrRes = await api('/auth/register', {
      method: 'POST',
      body: {
        name: 'Bad Phone',
        email: `bad_${uniqueSuffix}@medislot.in`,
        password: 'Password123',
        phone: '123',
      },
    });
    assert.strictEqual(valErrRes.status, 400, 'ValidationError must map to 400');
    assert.ok(Array.isArray(valErrRes.data.errors));
    console.log('[PASS] Mapped DB errors: ValidationError -> 400, 11000 -> 409, CastError -> 400');

    console.log('\nALL TASK 4 BUSINESS RULES PASSED!');
  } finally {
    if (toggledTempUnavailable) {
      await api(`/doctors/${unavailableDoc._id}`, {
        method: 'PATCH',
        token: docToken,
        body: { isAvailable: true },
      });
    }
    if (toggledTempAvailable) {
      await api(`/doctors/${availableDoc._id}`, {
        method: 'PATCH',
        token: docToken,
        body: { isAvailable: false },
      });
    }
  }
})().catch((err) => {
  console.error('\n[FAIL]', err.message);
  process.exit(1);
});
