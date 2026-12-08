const NodeCache = require('node-cache');

const ttlSeconds = Number(process.env.CACHE_TTL_SECONDS || 60);
const cache = new NodeCache({ stdTTL: ttlSeconds, checkperiod: 30, useClones: true });

const DOCTORS_ALL_CACHE_KEY = 'doctors:all';

const metrics = {
  hits: 0,
  misses: 0,
  invalidations: 0,
  lastMissDurationMs: null,
  lastHitDurationMs: null,
};

function getCached(key) {
  const start = process.hrtime.bigint();
  const value = cache.get(key);
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;

  if (value !== undefined) {
    metrics.hits += 1;
    metrics.lastHitDurationMs = Number(elapsedMs.toFixed(3));
    return { hit: true, value };
  }

  metrics.misses += 1;
  return { hit: false, value: null };
}

function setCached(key, value, missDurationMs = null) {
  cache.set(key, value);
  if (missDurationMs !== null) {
    metrics.lastMissDurationMs = Number(missDurationMs.toFixed(3));
  }
}

function deleteCacheKey(key) {
  const deleted = cache.del(key);
  if (deleted > 0) {
    metrics.invalidations += deleted;
  }
  return deleted;
}

function invalidatePrefix(prefix) {
  const keys = cache.keys().filter((k) => k.startsWith(prefix));
  if (keys.length > 0) {
    cache.del(keys);
    metrics.invalidations += keys.length;
  }
}

function clearAllCache() {
  cache.flushAll();
  metrics.invalidations += 1;
}

function getCacheMetrics() {
  return {
    ...metrics,
    keys: cache.keys(),
    stats: cache.getStats(),
  };
}

module.exports = {
  DOCTORS_ALL_CACHE_KEY,
  getCached,
  setCached,
  deleteCacheKey,
  invalidatePrefix,
  clearAllCache,
  getCacheMetrics,
};
