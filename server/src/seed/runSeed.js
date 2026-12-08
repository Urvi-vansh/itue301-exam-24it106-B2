require('dotenv').config();
const { connectDB, disconnectDB } = require('./config/db');
const { seedIfEmpty } = require('./seed/seedData');

(async () => {
  try {
    await connectDB();
    const result = await seedIfEmpty();
    console.log('[Seed] Done:', result);
  } catch (err) {
    console.error('[Seed] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
})();
