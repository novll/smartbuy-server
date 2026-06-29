const express = require('express');
const router  = express.Router();
const { getShopeeBestPrice } = require('../scrapers/shopee');
const { getLazadaBestPrice } = require('../scrapers/lazada');
const cache                  = require('../utils/cache');

/**
 * GET /api/price?q=Samsung+Galaxy+S25+Ultra
 * Returns best price from Shopee and Lazada for a given product.
 *
 * Response:
 * {
 *   query: "...",
 *   shopee: { price, url, image } | null,
 *   lazada: { price, url, image } | null,
 *   bestPrice: number,
 *   bestPlatform: "shopee" | "lazada" | null,
 *   savedAmount: number,
 *   fetchedAt: "ISO string"
 * }
 */
router.get('/', async (req, res) => {
  const query = (req.query.q || '').trim();
  if (!query || query.length < 2) {
    return res.status(400).json({ error: 'Query required' });
  }

  const cacheKey = `price:${query.toLowerCase()}`;
  const cached   = cache.get(cacheKey);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const [shopeeResult, lazadaResult] = await Promise.allSettled([
      getShopeeBestPrice(query),
      getLazadaBestPrice(query),
    ]);

    const shopee = shopeeResult.status === 'fulfilled' ? shopeeResult.value : null;
    const lazada = lazadaResult.status === 'fulfilled' ? lazadaResult.value : null;

    const prices    = [shopee?.price, lazada?.price].filter(Boolean);
    const bestPrice = prices.length ? Math.min(...prices) : null;
    const bestPlatform = bestPrice === shopee?.price ? 'shopee'
                       : bestPrice === lazada?.price ? 'lazada'
                       : null;

    const savedAmount = (shopee && lazada)
      ? Math.abs(shopee.price - lazada.price)
      : 0;

    const payload = {
      query,
      shopee : shopee  ? { price: shopee.price,  url: shopee.url,  image: shopee.image  } : null,
      lazada : lazada  ? { price: lazada.price,  url: lazada.url,  image: lazada.image  } : null,
      bestPrice,
      bestPlatform,
      savedAmount,
      fetchedAt: new Date().toISOString(),
    };

    // Cache price for 1 hour
    cache.set(cacheKey, payload, 3600);

    res.json(payload);
  } catch (err) {
    console.error('[/api/price]', err);
    res.status(500).json({ error: 'Price fetch failed', detail: err.message });
  }
});

/**
 * POST /api/price/batch
 * Body: { products: ["iPhone 16 Pro", "Samsung Galaxy S25 Ultra", ...] }
 * Returns prices for multiple products at once.
 */
router.post('/batch', async (req, res) => {
  const { products } = req.body;
  if (!Array.isArray(products) || products.length === 0) {
    return res.status(400).json({ error: 'products array required' });
  }
  if (products.length > 20) {
    return res.status(400).json({ error: 'Max 20 products per batch' });
  }

  try {
    const results = await Promise.all(
      products.map(async (name) => {
        const cacheKey = `price:${name.toLowerCase()}`;
        const cached   = cache.get(cacheKey);
        if (cached) return { name, ...cached, cached: true };

        const [shopeeR, lazadaR] = await Promise.allSettled([
          getShopeeBestPrice(name),
          getLazadaBestPrice(name),
        ]);

        const shopee = shopeeR.status === 'fulfilled' ? shopeeR.value : null;
        const lazada = lazadaR.status === 'fulfilled' ? lazadaR.value : null;
        const prices       = [shopee?.price, lazada?.price].filter(Boolean);
        const bestPrice    = prices.length ? Math.min(...prices) : null;
        const bestPlatform = bestPrice === shopee?.price ? 'shopee'
                           : bestPrice === lazada?.price ? 'lazada' : null;

        const payload = {
          name,
          shopee : shopee ? { price: shopee.price, url: shopee.url } : null,
          lazada : lazada ? { price: lazada.price, url: lazada.url } : null,
          bestPrice,
          bestPlatform,
          savedAmount: (shopee && lazada) ? Math.abs(shopee.price - lazada.price) : 0,
          fetchedAt: new Date().toISOString(),
        };

        cache.set(cacheKey, payload, 3600);
        return payload;
      })
    );

    res.json({ results });
  } catch (err) {
    console.error('[/api/price/batch]', err);
    res.status(500).json({ error: 'Batch price fetch failed' });
  }
});

module.exports = router;
