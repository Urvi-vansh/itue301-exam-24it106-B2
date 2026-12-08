const EventEmitter = require('events');

class AppointmentEventEmitter extends EventEmitter {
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

const appointmentEvents = new AppointmentEventEmitter();
appointmentEvents.AppointmentEventEmitter = AppointmentEventEmitter;

module.exports = appointmentEvents;
