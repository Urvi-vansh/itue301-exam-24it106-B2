import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AppointmentCard from '../components/AppointmentCard';

const STATUS_OPTIONS = ['All', 'booked', 'checked-in', 'in-consultation', 'completed', 'cancelled'];
const VISIT_TYPE_OPTIONS = ['All', 'in-person', 'video'];

export default function MyAppointmentsPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [visitTypeFilter, setVisitTypeFilter] = useState('All');

  useEffect(() => {
    let active = true;

    async function loadMyAppointments() {
      setLoading(true);
      setError('');
      try {
        const { data } = await apiRequest('/appointments/my', { token });
        if (active) {
          setAppointments(data.appointments || []);
        }
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }
        setError('Unable to load your appointments. Please try again.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadMyAppointments();
    return () => {
      active = false;
    };
  }, [token, logout, navigate]);

  async function handleCancel(appointmentNo) {
    setError('');
    setActionMsg('');
    try {
      const { data } = await apiRequest(`/appointments/${appointmentNo}/cancel`, {
        method: 'PATCH',
        token,
      });
      setAppointments((prev) =>
        prev.map((item) => (item.appointmentNo === appointmentNo ? data.appointment : item))
      );
      setActionMsg(`Appointment ${appointmentNo} has been cancelled.`);
    } catch (err) {
      if (err.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message || 'Unable to cancel appointment.');
    }
  }

  const filteredAppointments = appointments.filter(
    (a) =>
      (statusFilter === 'All' || a.status === statusFilter) &&
      (visitTypeFilter === 'All' || a.visitType === visitTypeFilter)
  );

  return (
    <section className="page-container">
      <div className="page-header">
        <div>
          <h1>My Appointments</h1>
          <p>Track upcoming visits, consultation mode, and live visit status.</p>
        </div>
        <Link to="/book" className="btn-primary">
          + Book New Slot
        </Link>
      </div>

      <div className="card filter-bar">
        <label className="filter-field">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field">
          <span>Visit Type</span>
          <select
            value={visitTypeFilter}
            onChange={(e) => setVisitTypeFilter(e.target.value)}
            aria-label="Filter by visit type"
          >
            {VISIT_TYPE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {actionMsg && <div className="alert alert-success">{actionMsg}</div>}

      {loading ? (
        <div className="card loading-state" role="status">
          Loading your appointments...
        </div>
      ) : filteredAppointments.length === 0 ? (
        <div className="card empty-state">
          <p>
            {appointments.length === 0
              ? 'You have no appointments yet.'
              : 'No appointments match the selected filters.'}
          </p>
          {appointments.length === 0 && (
            <Link to="/book" className="btn-primary">
              Book your first appointment
            </Link>
          )}
        </div>
      ) : (
        <div className="appointments-grid">
          {filteredAppointments.map((appt) => (
            <AppointmentCard
              key={appt.appointmentNo}
              appointmentNo={appt.appointmentNo}
              doctorName={appt.doctorName || appt.doctorId?.name || 'Doctor'}
              date={appt.date}
              timeSlot={appt.timeSlot}
              visitType={appt.visitType}
              status={appt.status}
              fee={appt.fee}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </section>
  );
}
