const NodeCache = require('node-cache');

// Default TTL: 1 hour. Individual calls can override.
const cache = new NodeCache({
  stdTTL     : Number(process.env.CACHE_TTL) || 3600,
  checkperiod: 600,
  useClones  : false,
});

module.exports = cache;
