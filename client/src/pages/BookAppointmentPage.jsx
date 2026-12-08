import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ALLOWED_TIME_SLOTS, derivePayableFee, formatDateDDMMYYYY } from '../utils/dateFormat';

export default function BookAppointmentPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [cacheInfo, setCacheInfo] = useState(null);

  // Controlled form state (payable fee is derived during render, NOT stored in state)
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState(ALLOWED_TIME_SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');

  const [bookedSlots, setBookedSlots] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function fetchDoctors() {
      setLoadingDoctors(true);
      setError('');
      try {
        const { data, cacheStatus, responseTimeMs } = await apiRequest('/doctors', { token });
        if (!active) return;
        const list = data.doctors || [];
        setDoctors(list);
        setCacheInfo({
          status: cacheStatus || (data.cached ? 'HIT' : 'MISS'),
          timeMs: responseTimeMs || data.responseTimeMs,
        });
        const firstAvailable = list.find((d) => d.isAvailable) || list[0];
        if (firstAvailable) {
          setSelectedDoctorId(firstAvailable._id);
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }
        setError(err.message);
      } finally {
        if (active) setLoadingDoctors(false);
      }
    }
    fetchDoctors();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  useEffect(() => {
    if (!selectedDoctorId || !date || !token) return;
    let active = true;
    apiRequest(`/doctors/${selectedDoctorId}/booked-slots?date=${encodeURIComponent(date)}`, {
      token,
    })
      .then(({ data }) => {
        if (active) setBookedSlots(data.bookedSlots || []);
      })
      .catch(() => {
        if (active) setBookedSlots([]);
      });
    return () => {
      active = false;
    };
  }, [selectedDoctorId, date, token]);

  // Derived during render from selected doctor and visit type
  const selectedDoctor = doctors.find((d) => d._id === selectedDoctorId) || null;
  const payableFee = selectedDoctor
    ? derivePayableFee(selectedDoctor.consultationFee, visitType)
    : 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const { data } = await apiRequest('/appointments', {
        method: 'POST',
        token,
        body: {
          doctorId: selectedDoctorId,
          date,
          timeSlot,
          visitType,
        },
      });
      setSuccessMsg(
        `Appointment confirmed! Appointment No: ${data.appointment.appointmentNo} (${
          data.appointment.doctorName
        }, ${formatDateDDMMYYYY(data.appointment.date)} at ${data.appointment.timeSlot}, ₹${
          data.appointment.fee
        })`
      );
      setBookedSlots((prev) => [...prev, timeSlot]);
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page-container">
      <div className="page-header">
        <div>
          <h1>Book an Appointment</h1>
          <p>Select a specialist, date, time slot, and visit mode. Video visits receive 20% off.</p>
        </div>
        {cacheInfo && (
          <span className="cache-badge">
            Doctors list: {cacheInfo.status} ({cacheInfo.timeMs ?? '—'} ms)
          </span>
        )}
      </div>

      {loadingDoctors ? (
        <div className="card loading-state" role="status">
          Loading available doctors...
        </div>
      ) : (
        <div className="booking-grid">
          <form onSubmit={handleSubmit} className="card form-stack">
            {error && <div className="alert alert-error">{error}</div>}
            {successMsg && (
              <div className="alert alert-success">
                <span>{successMsg}</span>{' '}
                <Link to="/my-appointments" className="inline-link">
                  View My Appointments →
                </Link>
              </div>
            )}

            <label className="field">
              <span>Doctor</span>
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Select a doctor
                </option>
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id} disabled={!doc.isAvailable}>
                    {doc.name} — {doc.specialization} (₹{doc.consultationFee})
                    {!doc.isAvailable ? ' [Unavailable]' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Date</span>
              <input
                type="date"
                value={date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span>Time Slot</span>
              <select value={timeSlot} onChange={(e) => setTimeSlot(e.target.value)} required>
                {ALLOWED_TIME_SLOTS.map((slot) => {
                  const isTaken = bookedSlots.includes(slot);
                  return (
                    <option key={slot} value={slot} disabled={isTaken}>
                      {slot} {isTaken ? '(Booked)' : ''}
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="field">
              <span>Visit Type</span>
              <div className="radio-group">
                <label className={visitType === 'in-person' ? 'radio-pill active' : 'radio-pill'}>
                  <input
                    type="radio"
                    name="visitType"
                    value="in-person"
                    checked={visitType === 'in-person'}
                    onChange={(e) => setVisitType(e.target.value)}
                  />
                  In-Person (100% fee)
                </label>
                <label className={visitType === 'video' ? 'radio-pill active' : 'radio-pill'}>
                  <input
                    type="radio"
                    name="visitType"
                    value="video"
                    checked={visitType === 'video'}
                    onChange={(e) => setVisitType(e.target.value)}
                  />
                  Video Consultation (80% fee)
                </label>
              </div>
            </div>

            <div className="fee-banner" aria-live="polite">
              <span>Payable fee: ₹{payableFee}</span>
              {selectedDoctor && visitType === 'video' && (
                <small>20% video discount applied (Base: ₹{selectedDoctor.consultationFee})</small>
              )}
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || !selectedDoctor || !selectedDoctor.isAvailable}
            >
              {submitting ? 'Confirming Booking...' : 'Confirm Appointment'}
            </button>
          </form>

          <aside className="card doctor-directory">
            <h2>Clinic Specialists</h2>
            <ul className="doctor-list">
              {doctors.map((doc) => (
                <li key={doc._id} className={doc._id === selectedDoctorId ? 'selected' : ''}>
                  <div>
                    <strong>{doc.name}</strong>
                    <span className="muted">{doc.specialization}</span>
                  </div>
                  <div className="doctor-meta">
                    <span>₹{doc.consultationFee}</span>
                    <span className={doc.isAvailable ? 'avail-on' : 'avail-off'}>
                      {doc.isAvailable ? 'Available' : 'Unavailable'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </section>
  );
}
