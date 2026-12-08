require('dotenv').config();
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { seedIfEmpty } = require('./seed/seedData');

// Register event listeners once at server startup
require('./listeners/reminderListener');

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await connectDB();
  await seedIfEmpty();

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[Server] MediSlot API running on http://localhost:${PORT}/api/v1`);
  });
}

start().catch((err) => {
  console.error('[Server] Startup error:', err);
  process.exit(1);
});
