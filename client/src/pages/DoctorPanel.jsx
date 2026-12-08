import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDateDDMMYYYY } from '../utils/dateFormat';

const NEXT_STATUS_ACTION = {
  booked: { label: 'Check In', next: 'checked-in' },
  'checked-in': { label: 'Start Consultation', next: 'in-consultation' },
  'in-consultation': { label: 'Complete Visit', next: 'completed' },
};

export default function DoctorPanel() {
  const { token } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [apptRes, docRes] = await Promise.all([
        apiRequest('/appointments', { token }),
        apiRequest('/doctors', { token }),
      ]);
      setAppointments(apptRes.data.appointments || []);
      setDoctors(docRes.data.doctors || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleStatusChange(appointmentNo, status) {
    setError('');
    try {
      const { data } = await apiRequest(`/appointments/${appointmentNo}/status`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      setAppointments((prev) =>
        prev.map((a) => (a.appointmentNo === appointmentNo ? data.appointment : a))
      );
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleAvailability(doctor) {
    setError('');
    try {
      const { data } = await apiRequest(`/doctors/${doctor._id}/availability`, {
        method: 'PATCH',
        token,
        body: { isAvailable: !doctor.isAvailable },
      });
      setDoctors((prev) => prev.map((d) => (d._id === doctor._id ? data.doctor : d)));
    } catch (err) {
      setError(err.message);
    }
  }

  const visibleAppointments =
    statusFilter === 'all'
      ? appointments
      : appointments.filter((a) => a.status === statusFilter);

  return (
    <section className="page-container">
      <div className="page-header">
        <div>
          <h1>Doctor Visit Panel</h1>
          <p>Move patients through check-in, consultation, and completion in real time.</p>
        </div>
        <button type="button" className="btn-outline" onClick={loadDashboard}>
          Refresh Queue
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card loading-state" role="status">
          Loading clinic queue...
        </div>
      ) : (
        <div className="doctor-panel-layout">
          <div className="card">
            <div className="panel-toolbar">
              <h2>Patient Queue ({visibleAppointments.length})</h2>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter appointments by status"
              >
                <option value="all">All Statuses</option>
                <option value="booked">Booked</option>
                <option value="checked-in">Checked In</option>
                <option value="in-consultation">In Consultation</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {visibleAppointments.length === 0 ? (
              <p className="muted">No appointments match the selected filter.</p>
            ) : (
              <div className="queue-table-wrap">
                <table className="queue-table">
                  <thead>
                    <tr>
                      <th>Appt #</th>
                      <th>Patient</th>
                      <th>Doctor</th>
                      <th>Date &amp; Slot</th>
                      <th>Type / Fee</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAppointments.map((appt) => {
                      const nextAction = NEXT_STATUS_ACTION[appt.status];
                      return (
                        <tr key={appt.appointmentNo}>
                          <td>
                            <strong>{appt.appointmentNo}</strong>
                          </td>
                          <td>
                            <div>{appt.patientName || 'Patient'}</div>
                            <small className="muted">{appt.patientPhone}</small>
                          </td>
                          <td>{appt.doctorName}</td>
                          <td>
                            {formatDateDDMMYYYY(appt.date)} · {appt.timeSlot}
                          </td>
                          <td>
                            {appt.visitType} · ₹{appt.fee}
                          </td>
                          <td>
                            <span className={`status-badge status-${appt.status}`}>
                              {appt.status}
                            </span>
                          </td>
                          <td className="table-actions">
                            {nextAction && (
                              <button
                                type="button"
                                className="btn-small"
                                onClick={() =>
                                  handleStatusChange(appt.appointmentNo, nextAction.next)
                                }
                              >
                                {nextAction.label}
                              </button>
                            )}
                            {['booked', 'checked-in', 'in-consultation'].includes(appt.status) && (
                              <button
                                type="button"
                                className="btn-small btn-danger-outline"
                                onClick={() => handleStatusChange(appt.appointmentNo, 'cancelled')}
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <aside className="card">
            <h2>Doctor Availability (Cache-Invalidating)</h2>
            <ul className="doctor-list">
              {doctors.map((doc) => (
                <li key={doc._id}>
                  <div>
                    <strong>{doc.name}</strong>
                    <span className="muted">{doc.specialization}</span>
                  </div>
                  <button
                    type="button"
                    className={doc.isAvailable ? 'btn-small' : 'btn-small btn-outline'}
                    onClick={() => handleToggleAvailability(doc)}
                  >
                    {doc.isAvailable ? 'Available' : 'Unavailable'}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </section>
  );
}
