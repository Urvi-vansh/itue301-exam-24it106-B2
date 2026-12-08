import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AppointmentCard from '../components/AppointmentCard';

export default function MyAppointmentsPage() {
  const { token } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiRequest('/appointments/my', { token });
      setAppointments(data.appointments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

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
      setError(err.message);
    }
  }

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

      {error && <div className="alert alert-error">{error}</div>}
      {actionMsg && <div className="alert alert-success">{actionMsg}</div>}

      {loading ? (
        <div className="card loading-state" role="status">
          Loading your appointments...
        </div>
      ) : appointments.length === 0 ? (
        <div className="card empty-state">
          <p>You have no appointments yet.</p>
          <Link to="/book" className="btn-primary">
            Book your first appointment
          </Link>
        </div>
      ) : (
        <div className="appointments-grid">
          {appointments.map((appt) => (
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
