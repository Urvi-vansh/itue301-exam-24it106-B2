const EventEmitter = require('events');

class ClinicEventEmitter extends EventEmitter {
  constructor() {
    super();
    this.eventLog = [];
    this.processedCount = 0;
  }

  recordLog(entry) {
    this.processedCount += 1;
    this.eventLog.unshift({
      id: this.processedCount,
      ...entry,
      processedAt: new Date().toISOString(),
    });
    if (this.eventLog.length > 100) {
      this.eventLog.pop();
    }
  }

  getStats() {
    return {
      processedCount: this.processedCount,
      recentEvents: this.eventLog.slice(0, 20),
    };
  }
}

const clinicEvents = new ClinicEventEmitter();

// Register asynchronous non-blocking background listeners
clinicEvents.on('appointment:booked', (payload) => {
  setImmediate(async () => {
    // Simulate async notification/audit work without blocking the HTTP response
    await new Promise((resolve) => setTimeout(resolve, 15));
    clinicEvents.recordLog({
      event: 'appointment:booked',
      appointmentNo: payload.appointmentNo,
      patientEmail: payload.patientEmail,
      doctorName: payload.doctorName,
      visitType: payload.visitType,
      fee: payload.fee,
      detail: `Confirmation queued for ${payload.appointmentNo} (${payload.visitType}, ₹${payload.fee})`,
    });
    console.log(
      `[EventEmitter] Async booking notification dispatched for ${payload.appointmentNo} -> ${payload.patientEmail}`
    );
  });
});

clinicEvents.on('appointment:statusChanged', (payload) => {
  setImmediate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    clinicEvents.recordLog({
      event: 'appointment:statusChanged',
      appointmentNo: payload.appointmentNo,
      previousStatus: payload.previousStatus,
      newStatus: payload.newStatus,
      updatedBy: payload.updatedBy,
      detail: `${payload.appointmentNo}: ${payload.previousStatus} -> ${payload.newStatus}`,
    });
    console.log(
      `[EventEmitter] Async status audit recorded for ${payload.appointmentNo}: ${payload.previousStatus} -> ${payload.newStatus}`
    );
  });
});

clinicEvents.on('appointment:cancelled', (payload) => {
  setImmediate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    clinicEvents.recordLog({
      event: 'appointment:cancelled',
      appointmentNo: payload.appointmentNo,
      cancelledBy: payload.cancelledBy,
      detail: `Slot released for ${payload.appointmentNo}`,
    });
    console.log(
      `[EventEmitter] Async cancellation notification & slot release logged for ${payload.appointmentNo}`
    );
  });
});

module.exports = { clinicEvents, ClinicEventEmitter };
