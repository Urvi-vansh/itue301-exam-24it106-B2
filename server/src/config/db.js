const mongoose = require('mongoose');

let memoryServer = null;

async function connectDB() {
  const useMemory = process.env.USE_MEMORY_DB === 'true';
  let uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medislot';

  if (useMemory) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log('[DB] Using in-memory MongoDB instance');
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[DB] Connected to MongoDB: ${mongoose.connection.name}`);
  } catch (err) {
    if (!useMemory && process.env.ALLOW_MEMORY_FALLBACK === 'true') {
      console.warn('[DB] Primary MongoDB unavailable, falling back to mongodb-memory-server...');
      const { MongoMemoryServer } = require('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
      await mongoose.connect(uri);
      console.log('[DB] Connected to fallback in-memory MongoDB');
    } else {
      throw err;
    }
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
