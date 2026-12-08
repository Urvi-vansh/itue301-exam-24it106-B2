const appointmentEvents = require('../events/appointmentEvents');

const REMINDER_DELAY_MS = Number(process.env.REMINDER_DELAY_MS || 2000);

let registered = false;

function registerReminderListener() {
  if (registered) return;
  registered = true;

  appointmentEvents.on('appointment-booked', (payload) => {
    setImmediate(async () => {
      try {
        const { appointmentNo, doctorName, date, timeSlot } = payload || {};
        console.log(
          `[REMINDER] start ${new Date().toISOString()} | ${appointmentNo} | ${doctorName} | ${date} ${timeSlot}`
        );

        await new Promise((resolve) => setTimeout(resolve, REMINDER_DELAY_MS));

        if (!appointmentNo) {
          throw new Error('Missing appointmentNo in reminder payload');
        }

        appointmentEvents.recordLog({
          event: 'appointment-booked',
          appointmentNo,
          doctorName,
          date,
          timeSlot,
          detail: `SMS reminder sent for ${appointmentNo} (${doctorName}, ${date} ${timeSlot})`,
        });

        console.log(
          `[REMINDER] done ${new Date().toISOString()} | ${appointmentNo} | SMS reminder sent`
        );
      } catch (err) {
        console.error(
          `[REMINDER] error ${new Date().toISOString()} |`,
          err.message || err
        );
      }
    });
  });
}

registerReminderListener();

module.exports = { registerReminderListener };
