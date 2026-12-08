import { formatDateDDMMYYYY } from '../utils/dateFormat';

const STATUS_COLOR_MAP = {
  booked: { bg: '#dbeafe', color: '#1d4ed8', border: '#93c5fd' },
  'checked-in': { bg: '#ccfbf1', color: '#0f766e', border: '#5eead4' },
  'in-consultation': { bg: '#ffedd5', color: '#c2410c', border: '#fdba74' },
  completed: { bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  cancelled: { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

export default function AppointmentCard({
  appointmentNo,
  doctorName,
  date,
  timeSlot,
  visitType,
  status,
  fee,
  onCancel,
}) {
  const statusStyle = STATUS_COLOR_MAP[status] || STATUS_COLOR_MAP.cancelled;
  const formattedDate = formatDateDDMMYYYY(date);

  return (
    <article className="appointment-card" data-testid={`appointment-card-${appointmentNo}`}>
      <div className="appointment-card-header">
        <div className="appointment-id-group">
          <span className="appointment-no">{appointmentNo}</span>
          {visitType === 'video' && <span className="video-tag">VIDEO</span>}
        </div>
        <span
          className="status-pill"
          style={{
            backgroundColor: statusStyle.bg,
            color: statusStyle.color,
            borderColor: statusStyle.border,
          }}
        >
          {status}
        </span>
      </div>

      <h3 className="appointment-doctor">{doctorName}</h3>

      <dl className="appointment-details">
        <div>
          <dt>Date</dt>
          <dd>{formattedDate}</dd>
        </div>
        <div>
          <dt>Time Slot</dt>
          <dd>{timeSlot}</dd>
        </div>
        <div>
          <dt>Visit Type</dt>
          <dd>{visitType}</dd>
        </div>
        <div>
          <dt>Fee</dt>
          <dd>₹{fee}</dd>
        </div>
      </dl>

      {status === 'booked' && typeof onCancel === 'function' && (
        <div className="appointment-actions">
          <button
            type="button"
            className="btn-cancel"
            onClick={() => onCancel(appointmentNo)}
          >
            Cancel
          </button>
        </div>
      )}
    </article>
  );
}
