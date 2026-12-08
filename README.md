# itue301-exam-24it106-B2 — MediSlot Multi-Speciality Clinic Platform

Full-stack appointment booking and visit-tracking platform built with **React + Vite** (`client/`) and **Express + MongoDB/Mongoose + node-cache + Node.js EventEmitter** (`server/`).

## Architecture

### Frontend (`client/`)
- **Pages (`client/src/pages/`)**:
  - `LoginPage.jsx` (`/`) — Sign in / Register patient, plus quick demo fill buttons for Patient, Doctor, and Admin.
  - `BookAppointmentPage.jsx` (`/book`, protected) — Controlled inputs (`useState`) for doctor, date, time slot (`09:00`–`12:30`), and visit type (`in-person` | `video`). Derives `Payable fee: ₹___` during render (video visits are 80% of consultation fee, rounded to nearest rupee). Displays a loading state while fetching `GET /api/v1/doctors`.
  - `MyAppointmentsPage.jsx` (`/my-appointments`, protected) — Fetches `GET /api/v1/appointments/my` with a loading state and renders `AppointmentCard` items.
  - `DoctorPanel.jsx` (`/doctor`, lazy-loaded via `React.lazy` + `Suspense`, `doctor` role required) — Manage patient queue transitions (`booked` -> `checked-in` -> `in-consultation` -> `completed` / `cancelled`) and toggle doctor availability.
- **Reusable Components (`client/src/components/`)**:
  - `AppointmentCard.jsx` — Purely presentational component accepting `{ appointmentNo, doctorName, date, timeSlot, visitType, status, fee, onCancel }`, formatting date as `DD/MM/YYYY`, rendering status pill colour-map badges, showing `VIDEO` tag only for `video` visits, and showing `Cancel` button only when `status === 'booked'`.
  - `NavBar.jsx` — React Router `Link`-based navigation (no full-page reloads).
  - `ProtectedRoute.jsx` — Redirects unauthenticated users to `/` and enforces role checks (`requiredRole="doctor"`).
- **State (`client/src/context/AuthContext.jsx`)**: Holds `{ user, token, role }`, `login()`, and `logout()`.

### Backend (`server/`)
- **Mongoose Collections (`server/src/models/`)**: `User`, `Doctor`, `Appointment` with schema-level `required`, `unique`, `enum`, `min`/`max`, `match`, and a partial unique index preventing double-booking (`doctorId + date + timeSlot`) for active appointments.
- **Middleware (`server/src/middleware/`)**:
  - `requestLogger` — Global logger on every request.
  - `authGuard` — JWT verification on protected routes.
  - `authorize(...roles)` — Role-based access control.
- **Performance & Async (`server/src/services/cacheService.js`, `server/src/events/clinicEvents.js`)**:
  - `node-cache` caches `GET /api/v1/doctors` (`X-Cache: HIT|MISS`) and invalidates on doctor mutations.
  - Custom `ClinicEventEmitter` (`EventEmitter`) processes async booking confirmations, status transitions, and cancellations without blocking API responses.

## REST API (`/api/v1/`)
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `GET /api/v1/doctors`
- `GET /api/v1/doctors/:id/booked-slots`
- `POST /api/v1/doctors` (`admin`)
- `PATCH /api/v1/doctors/:id/availability` (`doctor`, `admin`)
- `GET /api/v1/appointments/my`
- `GET /api/v1/appointments` (`doctor`, `admin`)
- `POST /api/v1/appointments`
- `PATCH /api/v1/appointments/:appointmentNo/cancel`
- `PATCH /api/v1/appointments/:appointmentNo/status` (`doctor`, `admin`)
- `GET /api/v1/health` & `GET /api/v1/metrics`

## Running Locally

```bash
# Backend
cd server
cp .env.example .env
npm install
npm run dev

# Frontend
cd client
npm install
npm run dev
```

Demo accounts (auto-seeded when DB is empty, password `Password123`):
- Patient: `patient@medislot.in`
- Doctor: `doctor@medislot.in`
- Admin: `admin@medislot.in`

## Performance Evidence (Task 2 — Lazy Loading `DoctorPanel`)

| Build Mode | Main JS Bundle | Separate `DoctorPanel` Chunk |
| --- | --- | --- |
| Before lazy loading (eager import) | `283.36 kB` (`89.04 kB` gzip) | None |
| After lazy loading (`React.lazy` + `Suspense`) | `280.49 kB` (`88.62 kB` gzip) | `4.20 kB` (`1.48 kB` gzip) |
