const express = require('express');
const router  = express.Router();
const { searchShopee }  = require('../scrapers/shopee');
const { searchLazada }  = require('../scrapers/lazada');
const cache             = require('../utils/cache');

/**
 * GET /api/search?q=iPhone+16+Pro&limit=10
 * Searches Shopee + Lazada in parallel, returns merged + deduped results.
 */
router.get('/', async (req, res) => {
  const query = (req.query.q || '').trim();
  const limit = Math.min(parseInt(req.query.limit) || 10, 30);

  if (!query || query.length < 2) {
    return res.status(400).json({ error: 'Query too short' });
  }

  const cacheKey = `search:${query.toLowerCase()}:${limit}`;
  const cached   = cache.get(cacheKey);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const [shopeeResults, lazadaResults] = await Promise.allSettled([
      searchShopee(query, limit),
      searchLazada(query, limit),
    ]);

    const shopee = shopeeResults.status === 'fulfilled' ? shopeeResults.value : [];
    const lazada = lazadaResults.status === 'fulfilled' ? lazadaResults.value : [];

    const payload = {
      query,
      shopee,
      lazada,
      total   : shopee.length + lazada.length,
      fetchedAt: new Date().toISOString(),
    };

    // Cache for 1 hour
    cache.set(cacheKey, payload, 3600);

    res.json(payload);
  } catch (err) {
    console.error('[/api/search]', err);
    res.status(500).json({ error: 'Search failed', detail: err.message });
  }
});

module.exports = router;
