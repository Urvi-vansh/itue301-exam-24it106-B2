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
  - `requestLogger` — Global logger logging `[METHOD] [PATH] [STATUS] [RESPONSE-TIME ms]` via `res.on('finish')`.
  - `authGuard` — JWT verification (`1h` expiry) attaching `req.user = { id, role }` and returning `401` if missing/invalid/expired.
  - `authorize(...roles)` — Role-based access control returning `403` when unauthorized.
  - `validateAppointment` — Validates `doctorId` (`mongoose.isValidObjectId`), non-past `date`, allowed `timeSlot`, and `visitType` before any database call.
- **Performance & Async (`server/src/services/cacheService.js`, `server/src/events/clinicEvents.js`)**:
  - `node-cache` caches `GET /api/v1/doctors` (`X-Cache: HIT|MISS`) and invalidates on doctor mutations.
  - Custom `ClinicEventEmitter` (`EventEmitter`) processes async booking confirmations, status transitions, and cancellations without blocking API responses.

## REST API (`/api/v1/`)
- `POST /api/v1/auth/register` (Public — forces `role: 'patient'`)
- `POST /api/v1/auth/login` (Public — issues `1h` JWT with `id` and `role`)
- `GET /api/v1/auth/me` (Authenticated)
- `GET /api/v1/doctors` (Public — `node-cache`)
- `GET /api/v1/doctors/:id/booked-slots` (Authenticated)
- `POST /api/v1/doctors` (`admin`)
- `PATCH /api/v1/doctors/:id` (`doctor` — toggles `isAvailable` and invalidates cache)
- `GET /api/v1/appointments/my` (`patient`)
- `GET /api/v1/appointments` (`doctor`, `admin`)
- `POST /api/v1/appointments` (`patient` — `validateAppointment` + server fee rule)
- `PATCH /api/v1/appointments/:id/cancel` (Owner only — `403` if not owner)
- `PATCH /api/v1/appointments/:id/status` (`doctor`)
- `GET /api/v1/health` & `GET /api/v1/metrics`

### Richardson Maturity Model
This API reaches **Level 2 (Resources, HTTP Verbs, and Status Codes)** of the Richardson Maturity Model.
It exposes distinct resource-oriented URIs (`/api/v1/doctors`, `/api/v1/appointments/:id/cancel`) paired with semantic HTTP methods (`GET`, `POST`, `PATCH`) and standard HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`), without implementing Level 3 HATEOAS hypermedia links.

### Mapped Database Errors (Task 4)
`errorHandler` translates Mongoose/MongoDB errors into clean JSON without exposing stack traces:
- **`ValidationError` → `400`**: `{ "success": false, "message": "Phone number must be exactly 10 digits", "errors": ["Phone number must be exactly 10 digits"] }`
- **Duplicate Key (`11000`) → `409`**: `{ "success": false, "message": "Duplicate value for email." }`
- **`CastError` → `400`**: `{ "success": false, "message": "Invalid identifier format for _id." }`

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

## Task 5 — Caching Response-Time Evidence (`GET /api/v1/doctors`)

Record 3 `MISS` (`X-Cache: MISS`, e.g. after `PATCH /api/v1/doctors/:id` invalidates `doctors:all`) and 3 `HIT` (`X-Cache: HIT`) response times in Postman:

| Request # | `X-Cache: MISS` (ms) | `X-Cache: HIT` (ms) |
| --- | --- | --- |
| Run 1 | `<fill from Postman>` | `<fill from Postman>` |
| Run 2 | `<fill from Postman>` | `<fill from Postman>` |
| Run 3 | `<fill from Postman>` | `<fill from Postman>` |
| **Average** | `<avg MISS ms>` | `<avg HIT ms>` |

Cache hits eliminate the MongoDB query and network round-trip by serving serialized doctor records directly from RAM via `node-cache`, lowering response latency and protecting the database during morning traffic spikes.

## Task 5 — Scaling Analysis (3 Backend Instances Behind a Load Balancer)

Running 3 Node.js instances breaks in-process state and naive concurrency checks because each instance only sees its own memory. First, `node-cache` becomes inconsistent across instances—invalidating `'doctors:all'` on instance 1 leaves stale doctor availability on instances 2 and 3—so replace it with a shared **Redis** cache. Second, an in-process `EventEmitter` loses pending 2-second reminders if that instance restarts or scales in, so move background jobs to a durable queue (**BullMQ on Redis** or **RabbitMQ**). Third, an application-level `findOne()` slot check before `create()` suffers a race condition when two simultaneous bookings hit different instances, so enforce atomicity in MongoDB via the unique partial index on `{ doctorId, date, timeSlot }` (mapping `11000` to `409`). Externalizing cache, job queues, and lock/uniqueness state keeps every API instance **stateless**, allowing any load-balanced node to serve any request safely.
